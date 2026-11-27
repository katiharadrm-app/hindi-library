// ============================================================
// प्रवेश व पंजीकरण
// ============================================================

function authShell(inner) {
  const libName = State.publicSettings.library_name || 'कटिहार मंडल हिन्दी पुस्तकालय'
  return `
  <div class="min-h-screen flex bg-app">
    <div class="hidden lg:flex lg:w-1/2 relative overflow-hidden text-white" style="background:linear-gradient(135deg,var(--red) 0%,var(--saffron) 100%)">
      <svg class="absolute bottom-0 left-0 w-full opacity-25" viewBox="0 0 1440 320" preserveAspectRatio="none" style="height:55%">
        <path d="M0,200 Q360,110 720,160 T1440,150 L1440,320 L0,320 Z" fill="rgba(255,255,255,0.5)"/>
        <path d="M0,260 Q360,180 720,230 T1440,220 L1440,320 L0,320 Z" fill="rgba(0,0,0,0.25)"/>
      </svg>
      <div class="relative z-10 p-12 flex flex-col justify-between">
        <div class="flex items-center gap-3">
          <div class="w-11 h-11 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center">${icon('library', 24)}</div>
          <span class="font-display text-xl font-semibold">${escapeHtml(libName)}</span>
        </div>
        <div>
          <h2 class="font-display text-4xl font-semibold leading-snug mb-3">हर शिखर की शुरुआत<br/>एक पन्ने से होती है।</h2>
          <p class="text-white/85 max-w-sm font-serif text-lg">अपना पठन प्रबंधित करें, पुस्तकें अनुरोध करें और एक समृद्ध संग्रह का अन्वेषण करें।</p>
        </div>
        <div class="text-white/60 text-sm">© ${dn(new Date().getFullYear())} ${escapeHtml(libName)}</div>
      </div>
    </div>
    <div class="flex-1 flex items-center justify-center p-6">
      <div class="w-full max-w-md fade-in">
        <div class="flex justify-end mb-4">${themeToggleBtn()}</div>
        ${inner}
      </div>
    </div>
  </div>`
}

function demoAccounts() {
  return ''
}
function demoRow(role, email, pass, label) {
  return ''
}
window.fillDemo = (email, pass) => {
  const e = document.getElementById('login-id'); const p = document.getElementById('login-pass')
  if (e) e.value = email; if (p) p.value = pass
  toast('डेमो जानकारी भर दी गई', 'info')
}

function renderLogin() {
  State.route = 'login'
  document.getElementById('app').innerHTML = authShell(`
    <div class="moved-notice-wrap">
      <div class="moved-notice-inner">
        <p class="moved-notice-text">
          The Website is moved to a new link
          <a href="https://railway-katihar-hindi-library.com/" target="_blank" rel="noopener noreferrer" class="moved-notice-link">https://railway-katihar-hindi-library.com/</a>
          . Please login on the new website
        </p>
      </div>
    </div>
    <h1 class="font-display text-3xl font-semibold mb-1 text-main">पुनः स्वागत है</h1>
    <p class="text-soft mb-6">अपने खाते में प्रवेश करें।</p>
    <form id="login-form" class="space-y-4">
      <div><label class="text-sm font-medium text-main">ईमेल या उपयोगकर्ता नाम</label>
        <input id="login-id" class="input mt-1.5" placeholder="aap@pustakalay.in" autocomplete="username" required /></div>
      <div>
        <div class="flex justify-between items-center mb-1.5">
          <label class="text-sm font-medium text-main">पासवर्ड</label>
          <button type="button" onclick="renderForgotPassword()" class="text-xs text-primary hover:underline">पासवर्ड भूल गए?</button>
        </div>
        <input id="login-pass" type="password" class="input" placeholder="••••••••" autocomplete="current-password" required /></div>
      <button type="submit" id="login-btn" class="btn btn-primary w-full">${icon('login', 18)} प्रवेश करें</button>
    </form>
    <p class="text-sm text-soft mt-6 text-center">
      खाता नहीं है? <button onclick="renderRegister()" class="text-red font-semibold hover:underline">पंजीकरण करें</button>
      <span class="mx-1.5 text-mute">·</span>
      <button onclick="renderPublic()" class="text-red font-semibold hover:underline">सूची देखें</button>
    </p>
  `)
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const btn = document.getElementById('login-btn')
    btn.disabled = true; btn.innerHTML = icon('spinner', 18) + ' प्रवेश हो रहा है...'
    try {
      await api('/api/auth/login', { method: 'POST', body: { identifier: document.getElementById('login-id').value.trim(), password: document.getElementById('login-pass').value } })
      const me = await api('/api/auth/me'); State.user = me.user
      toast('स्वागत है, ' + State.user.full_name.split(/\s+/)[0] + ' जी!')
      renderDashboard()
    } catch (err) { toast(err.message, 'error'); btn.disabled = false; btn.innerHTML = icon('login', 18) + ' प्रवेश करें' }
  })
}
window.renderLogin = renderLogin

function renderForgotPassword() {
  State.route = 'forgot-password'
  document.getElementById('app').innerHTML = authShell(`
    <h1 class="font-display text-3xl font-semibold mb-1 text-main">पासवर्ड रीसेट करें</h1>
    <p class="text-soft mb-6">अपना उपयोगकर्ता नाम या ईमेल दर्ज करें। हम आपको एक 4-अंकीय OTP भेजेंगे।</p>
    <form id="forgot-form" class="space-y-4">
      <div><label class="text-sm font-medium text-main">ईमेल या उपयोगकर्ता नाम</label>
        <input id="forgot-id" class="input mt-1.5" placeholder="aap@pustakalay.in" required /></div>
      <button type="submit" id="forgot-btn" class="btn btn-primary w-full">${icon('mail', 18)} OTP भेजें</button>
    </form>
    <p class="text-sm text-soft mt-6 text-center">
      <button onclick="renderLogin()" class="text-red font-semibold hover:underline">प्रवेश पर लौटें</button>
    </p>
  `)
  document.getElementById('forgot-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const btn = document.getElementById('forgot-btn')
    const identifier = document.getElementById('forgot-id').value.trim()
    btn.disabled = true; btn.innerHTML = icon('spinner', 18) + ' भेजा जा रहा है...'
    try {
      const res = await api('/api/auth/forgot-password', { method: 'POST', body: { identifier } })
      toast(res.message, 'success')
      renderResetPassword(identifier, res.maskedEmail)
    } catch (err) { toast(err.message, 'error'); btn.disabled = false; btn.innerHTML = icon('mail', 18) + ' OTP भेजें' }
  })
}
window.renderForgotPassword = renderForgotPassword

function renderResetPassword(identifier, maskedEmail = '') {
  const emailMsg = maskedEmail ? `आपके ईमेल <strong>${maskedEmail}</strong> पर` : 'आपके ईमेल पर';
  document.getElementById('app').innerHTML = authShell(`
    <h1 class="font-display text-3xl font-semibold mb-1 text-main">नया पासवर्ड बनाएँ</h1>
    <p class="text-soft mb-6">${emailMsg} भेजा गया 4-अंकीय OTP और नया पासवर्ड दर्ज करें।</p>
    <form id="reset-form" class="space-y-4">
      <div><label class="text-sm font-medium text-main">4-अंकीय OTP</label>
        <input id="reset-otp" class="input mt-1.5 font-mono text-center tracking-widest text-lg" placeholder="1234" maxlength="4" required /></div>
      <div><label class="text-sm font-medium text-main">नया पासवर्ड</label>
        <input id="reset-pass" type="password" class="input mt-1.5" placeholder="••••••••" required minlength="6" /></div>
      <button type="submit" id="reset-btn" class="btn btn-primary w-full">${icon('lock', 18)} पासवर्ड बदलें</button>
    </form>
    <p class="text-sm text-soft mt-6 text-center">
      <button onclick="renderLogin()" class="text-red font-semibold hover:underline">प्रवेश पर लौटें</button>
    </p>
  `)
  document.getElementById('reset-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const btn = document.getElementById('reset-btn')
    btn.disabled = true; btn.innerHTML = icon('spinner', 18) + ' अद्यतन हो रहा है...'
    try {
      const res = await api('/api/auth/reset-password', { 
        method: 'POST', 
        body: { identifier, otp: document.getElementById('reset-otp').value.trim(), new_password: document.getElementById('reset-pass').value } 
      })
      toast(res.message, 'success')
      renderLogin()
    } catch (err) { toast(err.message, 'error'); btn.disabled = false; btn.innerHTML = icon('lock', 18) + ' पासवर्ड बदलें' }
  })
}
window.renderResetPassword = renderResetPassword

function renderRegister() {
  State.route = 'register'
  const allowReg = State.publicSettings.allow_public_registration !== 'false'
  if (!allowReg) {
    document.getElementById('app').innerHTML = authShell(`
      <h1 class="font-display text-3xl font-semibold mb-1 text-main">पंजीकरण बंद है</h1>
      <p class="text-soft mb-6">सार्वजनिक पंजीकरण इस समय बंद है। कृपया प्रशासक से संपर्क करें।</p>
      <button onclick="renderLogin()" class="btn btn-primary w-full">प्रवेश पर लौटें</button>`)
    return
  }
  document.getElementById('app').innerHTML = authShell(`
    <h1 class="font-display text-3xl font-semibold mb-1 text-main">नया खाता बनाएँ</h1>
    <p class="text-soft mb-6">पुस्तक अनुरोध हेतु सदस्य के रूप में पंजीकरण करें।</p>
    <form id="reg-form" class="space-y-3.5">
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-sm font-medium text-main">HRMS ID <span class="text-red">*</span></label><input id="reg-hrmsid" class="input mt-1.5 uppercase" pattern="[A-Za-z]{6}" title="6 अंग्रेज़ी अक्षर" required /></div>
        <div><label class="text-sm font-medium text-main">पूरा नाम <span class="text-red">*</span></label><input id="reg-name" class="input mt-1.5" required /></div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-sm font-medium text-main">पदनाम (Designation) <span class="text-red">*</span></label><input id="reg-designation" class="input mt-1.5" required /></div>
        <div><label class="text-sm font-medium text-main">तैनाती स्थान (Posting) <span class="text-red">*</span></label><input id="reg-posting" class="input mt-1.5" required /></div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-sm font-medium text-main">विभाग (Department) <span class="text-red">*</span></label><input id="reg-dept" class="input mt-1.5" required /></div>
        <div><label class="text-sm font-medium text-main">नियंत्रक अधिकारी (Controlling Officer/Supervisor) <span class="text-red">*</span></label><input id="reg-supervisor" class="input mt-1.5" required /></div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-sm font-medium text-main">मोबाइल नंबर <span class="text-red">*</span></label><input id="reg-phone" type="tel" class="input mt-1.5" pattern="\\d{10}" title="10 अंकों का नंबर" required /></div>
        <div><label class="text-sm font-medium text-main">ईमेल <span class="text-red">*</span></label><input id="reg-email" type="email" class="input mt-1.5" required /></div>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="text-sm font-medium text-main">उपयोगकर्ता नाम <span class="text-red">*</span></label><input id="reg-username" class="input mt-1.5" required /></div>
        <div><label class="text-sm font-medium text-main">पासवर्ड <span class="text-red">*</span></label><input id="reg-pass" type="password" class="input mt-1.5" placeholder="कम से कम ६ अक्षर" required /></div>
      </div>
      <button type="submit" id="reg-btn" class="btn btn-primary w-full">${icon('user-plus', 18)} खाता बनाएँ</button>
    </form>
    <p class="text-sm text-soft mt-4 text-center">पहले से खाता है? <button onclick="renderLogin()" class="text-red font-semibold hover:underline">प्रवेश करें</button></p>
  `)
  document.getElementById('reg-form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const btn = document.getElementById('reg-btn')
    btn.disabled = true; btn.innerHTML = icon('spinner', 18) + ' बन रहा है...'
    try {
      const res = await api('/api/auth/register', { method: 'POST', body: {
        full_name: document.getElementById('reg-name').value.trim(),
        username: document.getElementById('reg-username').value.trim(),
        department: document.getElementById('reg-dept').value.trim(),
        email: document.getElementById('reg-email').value.trim(),
        password: document.getElementById('reg-pass').value,
        hrms_id: document.getElementById('reg-hrmsid').value.trim(),
        designation: document.getElementById('reg-designation').value.trim(),
        posting_place: document.getElementById('reg-posting').value.trim(),
        supervisor: document.getElementById('reg-supervisor').value.trim(),
        phone: document.getElementById('reg-phone').value.trim(),
      } })
      toast(res.message, 'success'); renderLogin()
    } catch (err) { toast(err.message, 'error'); btn.disabled = false; btn.innerHTML = icon('user-plus', 18) + ' खाता बनाएँ' }
  })
}
window.renderRegister = renderRegister

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST' }) } catch (e) {}
  State.user = null; toast('आपने निकासी कर ली', 'info'); renderPublic()
}
window.logout = logout


