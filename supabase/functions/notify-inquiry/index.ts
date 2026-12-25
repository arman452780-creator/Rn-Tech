import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendGmailMessage } from '../_shared/gmail.ts';

Deno.serve(async (req) => {
    if (req.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
    }

    try {
        const expectedSecret = Deno.env.get('INQUIRY_WEBHOOK_SECRET');
        const providedSecret = req.headers.get('x-webhook-secret');
        if (!expectedSecret || providedSecret !== expectedSecret) {
            return new Response(JSON.stringify({ error: 'Unauthorized webhook' }), { status: 401 });
        }

        const payload = await req.json();
        const record = payload?.record ?? payload;
        if (!record?.id || !record?.email || !record?.message) {
            return new Response(JSON.stringify({ error: 'Invalid inquiry payload' }), { status: 400 });
        }

        // Duplicate send protection
        if (record.notified_at) {
            return new Response(JSON.stringify({ ok: true, skipped: 'already_notified' }), { status: 200 });
        }

        const notifyTo = Deno.env.get('ADMIN_NOTIFY_EMAIL') || Deno.env.get('GMAIL_SENDER_EMAIL');
        if (!notifyTo) {
            throw new Error('ADMIN_NOTIFY_EMAIL not configured');
        }

        const subject = `New Website Inquiry from ${record.name || 'Visitor'}`;
        const bodyText = [
            'You received a new inquiry on RN-TECH:',
            '',
            `Name: ${record.name || 'Anonymous'}`,
            `Email: ${record.email}`,
            `Submitted: ${record.created_at || new Date().toISOString()}`,
            '',
            'Message:',
            record.message,
        ].join('\n');

        await sendGmailMessage({
            to: notifyTo,
            subject,
            bodyText,
            replyTo: record.email,
        });

        const supabaseUrl = Deno.env.get('SUPABASE_URL');
        const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        const adminClient = (supabaseUrl && serviceKey) ? createClient(supabaseUrl, serviceKey) : null;

        if (adminClient) {
            await adminClient
                .from('contact_messages')
                .update({ notified_at: new Date().toISOString() })
                .eq('id', record.id)
                .is('notified_at', null);
        }

        // Automatic V4 acknowledgement to student (independent, non-blocking)
        try {
            const recipient = String(record.email || '').trim();
            const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient) && !/[\r\n]/.test(recipient);
            if (validEmail && !record.ack_sent_at && adminClient) {
                const { data: claimed, error: claimErr } = await adminClient.rpc('claim_inquiry_auto_ack', {
                    p_inquiry_id: record.id,
                    p_email: recipient,
                });
                const shouldSendAck = !claimErr && claimed === true;

                if (shouldSendAck) {
                    const ackSubject = 'We received your inquiry | RN-TECH';
                    const ackText = [
                        'Thank you for contacting us',
                        '',
                        'Dear Student,',
                        'We have received your inquiry and will get back to you soon.',
                        'You can check our courses and registration details on our website. For batch timings and admission, please visit our academy or reply to this email.',
                        '',
                        'This is an automatic confirmation. Our team will reply to your inquiry separately.',
                        '',
                        'Visit our website: https://rntechraiyam.com',
                        'RN-TECH | +91 81021 66667 | +91 70502 89929',
                    ].join('\n');

                    const ackHtml = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px 12px;background:#f4f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px 16px;border-bottom:1px solid #f1f5f9;">
        <table role="presentation" cellspacing="0" cellpadding="0">
          <tr>
            <td style="vertical-align:middle;padding-right:12px;">
              <img src="https://rntechraiyam.com/Favicon.jpg" alt="RN-TECH" width="38" height="38" style="display:block;border-radius:10px;" />
            </td>
            <td style="vertical-align:middle;">
              <div style="font-size:16px;font-weight:700;color:#0f172a;letter-spacing:0.3px;">RN-TECH</div>
              <div style="font-size:12px;color:#64748b;">Computer &amp; Technical Institute</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <h1 style="margin:0 0 14px;font-size:18px;font-weight:700;color:#0f172a;">Thank you for contacting us</h1>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#334155;">Dear Student,</p>
        <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#334155;">We have received your inquiry and will get back to you soon.</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.65;color:#334155;">You can check our courses and registration details on our website. For batch timings and admission, please visit our academy or reply to this email.</p>
        <p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:#64748b;background:#f8fafc;border-left:3px solid #0ea5e9;padding:10px 12px;border-radius:6px;">This is an automatic confirmation. Our team will reply to your inquiry separately.</p>
        <a href="https://rntechraiyam.com" style="display:inline-block;padding:10px 18px;background:#0ea5e9;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;border-radius:8px;">Visit our website &rarr;</a>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #f1f5f9;font-size:12px;color:#64748b;line-height:1.6;">
        <strong style="color:#0f172a;">RN-TECH</strong><br />
        +91 81021 66667 | +91 70502 89929
      </td>
    </tr>
  </table>
</body>
</html>`;

                    await sendGmailMessage({
                        to: recipient,
                        subject: ackSubject,
                        bodyText: ackText,
                        bodyHtml: ackHtml,
                    });
                }
            }
        } catch (ackErr) {
            console.error('auto-ack error:', ackErr instanceof Error ? ackErr.message : 'unknown');
        }

        return new Response(JSON.stringify({ ok: true }), { status: 200 });
    } catch (err) {
        console.error('notify-inquiry error:', err instanceof Error ? err.message : 'unknown');
        return new Response(JSON.stringify({ ok: false, error: 'Notification failed' }), { status: 200 });
    }
});
