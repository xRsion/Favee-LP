(() => {
  const form = document.getElementById('favee-support-form');
  if (!form) return;
  const status = document.getElementById('favee-support-status');
  const button = form.querySelector('button[type=submit]');
  const endpoint = 'https://xrsion.co.jp/api/favee-contact';
  const language = document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'ja';
  const messages = {
    ja: {
      retryVerification: "認証を再試行する",
      verificationFailed: "安全確認が完了しませんでした。入力内容は保持されています。通信環境を確認し、認証を再試行してください。",
      preparing: "送信の準備中です",
      checking: "安全確認中です",
      checkingStatus: "安全確認を行っています。",
      send: "送信する",
      reconnect: "再接続する",
      unavailable: "現在、送信の準備ができません。時間をおいて「再接続する」を押してください。",
      sending: "送信中です",
      sent: "送信しました",
      success: "お問い合わせを受け付けました。ご入力のメールアドレスへ担当者からご連絡します。",
      wait: "時間をおいてお試しください",
      rateLimit: "送信回数が上限に達しました。時間をおいてお試しください。",
      checkReceipt: "受付状況をご確認ください",
      ambiguous: "受付状況を確認できませんでした。重複を避けるため、この画面からは再送しません。しばらくたっても連絡がない場合は、時間をおいて改めてお問い合わせください。",
      invalidOrNetwork: "入力内容と通信状況をご確認ください。内容は保持されています。「再接続する」を押してから再度お試しください。",
      networkInterrupted: "通信が途切れ、受付状況を確認できませんでした。重複を避けるため、この画面からは再送しません。",
    },
    en: {
      retryVerification: "Retry verification",
      verificationFailed: "Verification could not be completed. Your entries have been kept. Check your connection and retry verification.",
      preparing: "Preparing to send…",
      checking: "Verifying…",
      checkingStatus: "Verifying your request.",
      send: "Send",
      reconnect: "Reconnect",
      unavailable: "The form is not ready to send at the moment. Please wait, then select “Reconnect”.",
      sending: "Sending…",
      sent: "Sent",
      success: "Your inquiry has been received. Our support team will reply to the email address you provided.",
      wait: "Please try again later",
      rateLimit: "You have reached the submission limit. Please try again later.",
      checkReceipt: "Check the status of your inquiry",
      ambiguous: "We could not confirm whether your inquiry was received. To avoid duplicates, this page will not send it again. If you do not hear from us after some time, please submit a new inquiry later.",
      invalidOrNetwork: "Please check your entries and connection. Your entries have been kept. Select “Reconnect” before trying again.",
      networkInterrupted: "The connection was interrupted, so we could not confirm whether your inquiry was received. To avoid duplicates, this page will not send it again.",
    }
  }[language];
  function localizeValidity() {
    if (language !== 'en') return;
    const requiredMessages = {
      name: 'Please enter your name.',
      email: 'Please enter your email address.',
      message: 'Please enter your message.',
      consent: 'Please agree to the use of your information before sending.'
    };
    for (const [name, message] of Object.entries(requiredMessages)) {
      const field = form.elements.namedItem(name);
      field.setCustomValidity('');
      if (field.validity.valueMissing) field.setCustomValidity(message);
      else if (field.validity.typeMismatch) field.setCustomValidity('Please enter a valid email address.');
      else if (field.validity.tooLong) field.setCustomValidity(`Please use no more than ${field.maxLength} characters.`);
    }
  }
  if (language === 'en') {
    const clearValidity = event => {
      if (typeof event.target.setCustomValidity === 'function') event.target.setCustomValidity('');
    };
    form.addEventListener('input', clearValidity);
    form.addEventListener('change', clearValidity);
  }
  let token = null, sending = false, sent = false;
  let required = false, challenge = '', widgetId = null, loader = null, locked = false;
  const verification = document.createElement('div');
  verification.id = 'favee-support-verification';
  verification.hidden = true;
  button.before(verification);
  function verificationFailed() {
    challenge = '';
    if (sending || sent || locked) return;
    token = null; button.disabled = false; button.textContent = messages.retryVerification;
    status.textContent = messages.verificationFailed;
  }
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve();
    if (loader) return loader;
    loader = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(() => { script.remove(); reject(new Error()); }, 15000);
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => { clearTimeout(timeout); window.turnstile ? resolve() : reject(new Error()); };
      script.onerror = () => { clearTimeout(timeout); script.remove(); reject(new Error()); };
      document.head.appendChild(script);
    }).catch(error => { loader = null; throw error; });
    return loader;
  }
  async function prepare() {
    token = null; challenge = ''; button.disabled = true; button.textContent = messages.preparing;
    try {
      const response = await fetch(endpoint, {method:'GET',credentials:'omit',cache:'no-store'});
      const data = await response.json();
      if (!response.ok || typeof data.token !== 'string') throw new Error();
      required = data.turnstileRequired === true;
      if (widgetId !== null && window.turnstile) { window.turnstile.remove(widgetId); widgetId = null; }
      verification.hidden = !required;
      if (required) {
        if (data.turnstileSiteKey !== '0x4AAAAAAGXFSSyNgVwlpPjy') throw new Error();
        await loadTurnstile();
        token = data.token;
        button.textContent = messages.checking; status.textContent = messages.checkingStatus;
        widgetId = window.turnstile.render(verification, {
          sitekey: data.turnstileSiteKey, action: 'favee_support', size: 'flexible', language,
          'response-field': false,
          callback: value => {
            challenge = value;
            if (!sending && !sent && !locked && token) {
              button.disabled = false; button.textContent = messages.send; status.textContent = '';
            }
          },
          'expired-callback': verificationFailed,
          'error-callback': () => { verificationFailed(); return true; },
          'timeout-callback': verificationFailed
        });
      } else {
        token = data.token; button.textContent = messages.send; button.disabled = false; status.textContent = '';
      }
    } catch (_) {
      token = null;
      button.textContent = messages.reconnect; button.disabled = false;
      status.textContent = messages.unavailable;
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (sending || sent || locked) return;
    if (!token) { await prepare(); return; }
    localizeValidity();
    if (!form.reportValidity()) return;
    if (required && !challenge) { await prepare(); return; }
    const values = new FormData(form);
    const body = {token,name:values.get('name'),email:values.get('email'),category:values.get('category'),message:values.get('message'),website:values.get('website') || '',consent:values.get('consent') === 'on'};
    if (required) body.turnstileToken = challenge;
    sending = true; button.disabled = true; button.textContent = messages.sending; status.textContent = '';
    try {
      const encoded = JSON.stringify(body);
      const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(encoded));
      const hash = [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
      const response = await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-Amz-Content-Sha256':hash},body:encoded});
      const data = await response.json();
      if (response.ok && data.sent === true) {
        sent = true; form.reset(); button.textContent = messages.sent;
        status.textContent = messages.success;
      } else if (response.status === 429) {
        locked = true;
        button.textContent = messages.wait;
        status.textContent = messages.rateLimit;
      } else if (response.status === 409 || response.status === 503) {
        locked = true;
        button.textContent = messages.checkReceipt;
        status.textContent = messages.ambiguous;
      } else {
        token = null; button.disabled = false; button.textContent = messages.reconnect;
        status.textContent = messages.invalidOrNetwork;
      }
    } catch (_) {
      locked = true;
      button.textContent = messages.checkReceipt;
      status.textContent = messages.networkInterrupted;
    } finally { sending = false; }
  });
  prepare();
})();
