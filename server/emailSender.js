import tls from 'node:tls';

const DISPOSABLE_DOMAINS = new Set([
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'guerrillamail.com',
  'sharklasers.com',
  'yopmail.com',
  'mailinator.com',
  'trashmail.com',
  'dispostable.com',
  'maildrop.cc',
  'linshiyouxiang.net',
  'bccto.me',
  'chacuo.net',
  '027168.com',
  'snapmail.cc',
  'moakt.com',
  'getnada.com',
  'mailnesia.com',
]);

export function validateEmailAddress(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 100) {
    return { ok: false, error: '请输入有效的邮箱地址（如 name@qq.com）' };
  }
  const [localPart, domain] = email.split('@');
  if (localPart.includes('+')) {
    return { ok: false, error: '不支持包含 + 号的邮箱别名，请使用主邮箱地址' };
  }
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { ok: false, error: '不支持临时一次性邮箱，请使用常用个人邮箱' };
  }
  return { ok: true, email };
}

function encodeUtf8Header(text) {
  return `=?UTF-8?B?${Buffer.from(String(text), 'utf8').toString('base64')}?=`;
}

export function sendSmtpSsl({ host, port = 465, user, pass, from, to, subject, text }) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host, port: Number(port) || 465, servername: host, rejectUnauthorized: true },
      () => {}
    );
    socket.setEncoding('utf8');
    socket.setTimeout(15000);

    let buffer = '';
    let step = 0;
    let settled = false;

    const finish = (err) => {
      if (settled) return;
      settled = true;
      try {
        socket.end();
      } catch {
        // Ignore
      }
      if (err) reject(err);
      else resolve({ ok: true });
    };

    const sendLine = (line) => socket.write(`${line}\r\n`);
    const senderAddr = from || user;
    const messageBody = [
      `From: ${encodeUtf8Header('BumpAI')} <${senderAddr}>`,
      `To: <${to}>`,
      `Subject: ${encodeUtf8Header(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(String(text), 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n'),
      '.',
    ].join('\r\n');

    socket.on('timeout', () => finish(new Error('SMTP 连接超时，请稍后重试')));
    socket.on('error', (err) => finish(new Error(`SMTP 发送失败: ${err.message}`)));

    socket.on('data', (chunk) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line || /^\d{3}-/.test(line)) continue;
        const code = Number(line.slice(0, 3));
        if (!Number.isFinite(code)) continue;
        if (code >= 400) {
          return finish(new Error(`SMTP 拒绝 (${code}): ${line}`));
        }
        if (step === 0 && code === 220) {
          step = 1;
          sendLine('EHLO bumpai.bond');
        } else if (step === 1 && code === 250) {
          step = 2;
          sendLine('AUTH LOGIN');
        } else if (step === 2 && code === 334) {
          step = 3;
          sendLine(Buffer.from(user, 'utf8').toString('base64'));
        } else if (step === 3 && code === 334) {
          step = 4;
          sendLine(Buffer.from(pass, 'utf8').toString('base64'));
        } else if (step === 4 && code === 235) {
          step = 5;
          sendLine(`MAIL FROM:<${senderAddr}>`);
        } else if (step === 5 && code === 250) {
          step = 6;
          sendLine(`RCPT TO:<${to}>`);
        } else if (step === 6 && (code === 250 || code === 251)) {
          step = 7;
          sendLine('DATA');
        } else if (step === 7 && code === 354) {
          step = 8;
          sendLine(messageBody);
        } else if (step === 8 && code === 250) {
          step = 9;
          sendLine('QUIT');
          return finish(null);
        }
      }
    });
  });
}

export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendVerificationCodeEmail(to, code) {
  if (!isSmtpConfigured()) {
    throw new Error('邮件发信服务尚未配置，请联系站长配置 SMTP');
  }
  return sendSmtpSsl({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || 465,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: `【BumpAI】注册验证码：${code}`,
    text: [
      '你好！',
      '',
      `你正在注册 BumpAI（https://bumpai.bond），你的 6 位邮箱验证码为：${code}`,
      '',
      '验证码 10 分钟内有效，请勿泄露给他人。如非本人操作，请忽略此邮件。',
      '',
      '— BumpAI（AI 碰头 · 同问共振社交网络）',
    ].join('\n'),
  });
}

export async function sendPasswordResetEmail(to, code) {
  if (!isSmtpConfigured()) {
    throw new Error('邮件发信服务尚未配置，请联系站长配置 SMTP');
  }
  return sendSmtpSsl({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT || 465,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: `【BumpAI】密码重置验证码：${code}`,
    text: [
      '你好！',
      '',
      `你正在重置 BumpAI（https://bumpai.bond）的登录密码，6 位验证码为：${code}`,
      '',
      '验证码 10 分钟内有效。如果这不是你的操作，请忽略此邮件，你的密码不会被修改。',
      '',
      '— BumpAI',
    ].join('\n'),
  });
}

export async function sendBumpRecallEmail(to, title, body, url) {
  if (!isSmtpConfigured() || !to) return;
  try {
    await sendSmtpSsl({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT || 465,
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: `【BumpAI】${title}`,
      text: [
        title,
        '',
        body,
        '',
        `立即查看并加入：${url}`,
        '',
        '（如需关闭邮件提醒，可登录 BumpAI 在个人资料中随时关闭）',
      ].join('\n'),
    });
  } catch {
    // Never break main flow on background email error
  }
}
