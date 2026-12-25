import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendGmailMessage } from '../_shared/gmail.ts';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }
    if (req.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
            status: 405,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    try {
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const userClient = createClient(supabaseUrl, anonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        const { data: { user }, error: userErr } = await userClient.auth.getUser();
        if (userErr || !user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        // Verify caller is in public.admin_users allowlist
        const { data: adminRow, error: adminErr } = await userClient
            .from('admin_users')
            .select('uid')
            .eq('uid', user.id)
            .maybeSingle();

        if (adminErr || !adminRow) {
            return new Response(JSON.stringify({ error: 'Forbidden: admin only' }), {
                status: 403,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const { id, subject, replyText } = await req.json();
        if (!id || !replyText || !String(replyText).trim()) {
            return new Response(JSON.stringify({ error: 'Inquiry id and replyText are required' }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const { data: inquiry, error: inqErr } = await userClient
            .from('contact_messages')
            .select('id, name, email, message')
            .eq('id', id)
            .single();

        if (inqErr || !inquiry?.email) {
            return new Response(JSON.stringify({ error: 'Inquiry not found' }), {
                status: 404,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const safeName = String(inquiry.name || 'Student').replace(/[&<>"']/g, (c) =>
            ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)
        );
        const safeReplyHtml = String(replyText).trim()
            .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c))
            .replace(/\r?\n/g, '<br>');

        const bodyHtml = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#eef3f8;color:#26384c;font:16px Arial,sans-serif"><div style="max-width:650px;margin:24px auto;padding:0 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e0e7ef;border-radius:12px;overflow:hidden;background:#fff"><tr><td style="background:#fff;padding:14px 24px;border-bottom:4px solid #d81f37"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="https://rntechraiyam.com/Favicon.jpg" alt="RN-TECH logo" width="56" style="display:block;width:56px;height:auto;border-radius:8px"></td><td style="padding-left:16px;border-left:1px solid #e4e9ef"><div style="font-size:20px;color:#15283b;font-weight:bold">RN-TECH Computer Academy</div><div style="font-size:12px;color:#66788b;margin-top:4px">Learn today. Lead tomorrow.</div></td></tr></table></td></tr><tr><td style="padding:26px"><div style="font-size:12px;color:#b91f36;font-weight:bold;letter-spacing:1.3px">INQUIRY RESPONSE</div><h1 style="font-size:18px;font-weight:600;line-height:1.35;margin:10px 0 22px;color:#182b40">Thank you for contacting us</h1><p>Dear ${safeName},</p><p style="line-height:1.6">${safeReplyHtml}</p><p style="margin:20px 0"><a href="https://rntechraiyam.com" style="display:inline-block;background:#172b43;color:#fff;padding:8px 12px;font-size:13px;font-weight:bold;text-decoration:none;border-radius:6px">Visit our website &rarr;</a></p><p style="line-height:1.65;font-size:13px;color:#576a7e;margin-top:24px">Best regards,<br><span style="font-weight:600;color:#26384c">RN-TECH Computer Academy</span><br>Raiyam, Madhubani, Bihar<br><a href="tel:+918102166667" style="color:#26384c;text-decoration:none">+91 81021 66667</a> &nbsp;|&nbsp; <a href="tel:+917050289929" style="color:#26384c;text-decoration:none">+91 70502 89929</a></p></td></tr><tr><td style="padding:12px 26px;border-top:1px solid #e4e9ef;background:#f5f8fb;font-size:11px;color:#61758a">RN-TECH Computer Academy &middot; <a href="https://rntechraiyam.com" style="color:#a92335">rntechraiyam.com</a><br>You received this email in reply to your website inquiry.</td></tr></table></div></body></html>`;

        await sendGmailMessage({
            to: inquiry.email,
            subject: String(subject || 'Re: RN-TECH Inquiry').trim(),
            bodyText: `Dear ${inquiry.name || 'Student'},\n\n${String(replyText).trim()}\n\nBest regards,\nRN-TECH Computer Academy\nRaiyam, Madhubani, Bihar\n+91 81021 66667 | +91 70502 89929\nhttps://rntechraiyam.com`,
            bodyHtml,
        });

        await userClient
            .from('contact_messages')
            .update({ status: 'resolved' })
            .eq('id', id);

        return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('send-inquiry-reply error:', err instanceof Error ? err.message : 'unknown');
        return new Response(JSON.stringify({ error: 'Failed to send reply' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
