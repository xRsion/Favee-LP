(() => {
  const form = document.getElementById('favee-support-form');
  if (!form) return;
  const status = document.getElementById('favee-support-status');
  const button = form.querySelector('button[type=submit]');
  const endpoint = 'https://xrsion.co.jp/api/favee-contact';
  let token = null, sending = false, sent = false;
  let required = false, challenge = '', widgetId = null, loader = null, locked = false;
  const verification = document.createElement('div');
  verification.id = 'favee-support-verification';
  verification.hidden = true;
  button.before(verification);
  function verificationFailed() {
    challenge = '';
    if (sending || sent || locked) return;
    token = null; button.disabled = false; button.textContent = '認証を再試行する';
    status.textContent = '安全確認が完了しませんでした。入力内容は保持されています。通信環境を確認し、認証を再試行してください。';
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
    token = null; challenge = ''; button.disabled = true; button.textContent = '送信の準備中です';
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
        button.textContent = '安全確認中です'; status.textContent = '安全確認を行っています。';
        widgetId = window.turnstile.render(verification, {
          sitekey: data.turnstileSiteKey, action: 'favee_support', size: 'flexible', language: 'ja',
          'response-field': false,
          callback: value => {
            challenge = value;
            if (!sending && !sent && !locked && token) {
              button.disabled = false; button.textContent = '送信する'; status.textContent = '';
            }
          },
          'expired-callback': verificationFailed,
          'error-callback': () => { verificationFailed(); return true; },
          'timeout-callback': verificationFailed
        });
      } else {
        token = data.token; button.textContent = '送信する'; button.disabled = false; status.textContent = '';
      }
    } catch (_) {
      token = null;
      button.textContent = '再接続する'; button.disabled = false;
      status.textContent = '現在、送信の準備ができません。時間をおいて「再接続する」を押してください。';
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault(); if (sending || sent || locked) return;
    if (!token) { await prepare(); return; }
    if (!form.reportValidity()) return;
    if (required && !challenge) { await prepare(); return; }
    const values = new FormData(form);
    const body = {token,name:values.get('name'),email:values.get('email'),category:values.get('category'),message:values.get('message'),website:values.get('website') || '',consent:values.get('consent') === 'on'};
    if (required) body.turnstileToken = challenge;
    sending = true; button.disabled = true; button.textContent = '送信中です'; status.textContent = '';
    try {
      const encoded = JSON.stringify(body);
      const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(encoded));
      const hash = [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
      const response = await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-Amz-Content-Sha256':hash},body:encoded});
      const data = await response.json();
      if (response.ok && data.sent === true) {
        sent = true; form.reset(); button.textContent = '送信しました';
        status.textContent = 'お問い合わせを受け付けました。ご入力のメールアドレスへ担当者からご連絡します。';
      } else if (response.status === 429) {
        locked = true;
        button.textContent = '時間をおいてお試しください';
        status.textContent = '送信回数が上限に達しました。時間をおいてお試しください。';
      } else if (response.status === 409 || response.status === 503) {
        locked = true;
        button.textContent = '受付状況をご確認ください';
        status.textContent = '受付状況を確認できませんでした。重複を避けるため、この画面からは再送しません。しばらくたっても連絡がない場合は、時間をおいて改めてお問い合わせください。';
      } else {
        token = null; button.disabled = false; button.textContent = '再接続する';
        status.textContent = '入力内容と通信状況をご確認ください。内容は保持されています。「再接続する」を押してから再度お試しください。';
      }
    } catch (_) {
      locked = true;
      button.textContent = '受付状況をご確認ください';
      status.textContent = '通信が途切れ、受付状況を確認できませんでした。重複を避けるため、この画面からは再送しません。';
    } finally { sending = false; }
  });
  prepare();
})();
