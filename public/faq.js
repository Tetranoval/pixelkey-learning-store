const themeButton=document.querySelector('#faq-theme-toggle');
function setFaqTheme(theme){document.documentElement.dataset.theme=theme;localStorage.setItem('pixelkey-theme',theme);themeButton.textContent=theme==='dark'?'☀':'☾';themeButton.setAttribute('aria-label',theme==='dark'?'Включить светлую тему':'Включить тёмную тему');document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#19191d':'#f6f5f2')}
setFaqTheme(localStorage.getItem('pixelkey-theme')||'light');
themeButton.addEventListener('click',()=>setFaqTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));
