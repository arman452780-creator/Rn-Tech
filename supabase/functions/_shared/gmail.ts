// Shared Gmail API send-only helper (never logs secrets or tokens).
export interface SendGmailParams {
    to: string;
    subject: string;
    bodyText: string;
    bodyHtml?: string;
    replyTo?: string;
}

function toBase64Url(input: string): string {
    const bytes = new TextEncoder().encode(input);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendGmailMessage({ to, subject, bodyText, bodyHtml, replyTo }: SendGmailParams): Promise<void> {
    const clientId = Deno.env.get('GMAIL_CLIENT_ID');
    const clientSecret = Deno.env.get('GMAIL_CLIENT_SECRET');
    const refreshToken = Deno.env.get('GMAIL_REFRESH_TOKEN');
    const senderEmail = Deno.env.get('GMAIL_SENDER_EMAIL');

    if (!clientId || !clientSecret || !refreshToken || !senderEmail) {
        throw new Error('Missing Gmail server-side configuration');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
        }),
    });

    if (!tokenRes.ok) {
        throw new Error(`Gmail OAuth token exchange failed (${tokenRes.status})`);
    }

    const { access_token: accessToken } = await tokenRes.json();
    if (!accessToken) {
        throw new Error('Gmail OAuth response missing access_token');
    }

    const boundary = `rntech_${crypto.randomUUID().replace(/-/g, '')}`;
    const baseHeaders = [
        `From: RN-TECH Computer Academy <${senderEmail}>`,
        `To: ${to}`,
        ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
    ];
    const mimeBody = bodyHtml
        ? [
            ...baseHeaders,
            `Content-Type: multipart/alternative; boundary="${boundary}"`,
            '',
            `--${boundary}`,
            'Content-Type: text/plain; charset="UTF-8"',
            '',
            bodyText,
            `--${boundary}`,
            'Content-Type: text/html; charset="UTF-8"',
            '',
            bodyHtml,
            `--${boundary}--`,
        ].join('\r\n')
        : [
            ...baseHeaders,
            'Content-Type: text/plain; charset="UTF-8"',
            '',
            bodyText,
        ].join('\r\n');

    const raw = toBase64Url(mimeBody);

    const sendRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
    });

    if (!sendRes.ok) {
        throw new Error(`Gmail send failed (${sendRes.status})`);
    }
}
