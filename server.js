const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'pixelkey.sqlite'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
function transaction(callback) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = callback(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, platform TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Игра', price INTEGER NOT NULL, old_price INTEGER,
    badge TEXT DEFAULT '', color TEXT DEFAULT 'violet', description TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    release_year INTEGER, synopsis TEXT NOT NULL DEFAULT '', requirements TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, nickname TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, customer_name TEXT NOT NULL, email TEXT NOT NULL,
    total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'Новый', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    customer_id INTEGER REFERENCES customers(id), is_read INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER, title TEXT NOT NULL, price INTEGER NOT NULL, quantity INTEGER NOT NULL
  );
`);
for (const [column, definition] of [['release_year','INTEGER'],['synopsis',"TEXT NOT NULL DEFAULT ''"],['requirements',"TEXT NOT NULL DEFAULT ''"]]) {
  if (!db.prepare('PRAGMA table_info(products)').all().some(item => item.name === column)) db.exec(`ALTER TABLE products ADD COLUMN ${column} ${definition}`);
}
if (!db.prepare('PRAGMA table_info(orders)').all().some(column => column.name === 'customer_id')) {
  db.exec('ALTER TABLE orders ADD COLUMN customer_id INTEGER REFERENCES customers(id)');
}
if (!db.prepare('PRAGMA table_info(orders)').all().some(column => column.name === 'is_read')) db.exec('ALTER TABLE orders ADD COLUMN is_read INTEGER NOT NULL DEFAULT 0');
db.prepare("UPDATE orders SET status='Оплачен' WHERE status='Оплачен · демо'").run();

const seed = [
  ['Baldur’s Gate 3', 'PC · Steam', 'RPG', 2499, 3499, 'Хит', 'violet', 'Легендарная ролевая игра о дружбе, предательстве и свободе выбора.'],
  ['Hogwarts Legacy', 'PC · Steam', 'Приключения', 1899, 2999, '−37%', 'blue', 'Откройте для себя магический мир и собственную историю в Хогвартсе.'],
  ['Cyberpunk 2077', 'PC · Steam', 'RPG', 1599, 2499, '−36%', 'orange', 'Погрузитесь в Найт-Сити — город будущего, который никогда не спит.'],
  ['Stardew Valley', 'PC · Steam', 'Инди', 599, null, 'Уютная игра', 'green', 'Постройте ферму мечты и найдите своё место в тихой долине.'],
  ['Elden Ring', 'PC · Steam', 'Приключения', 2799, 3999, 'Выбор игроков', 'red', 'Исследуйте Междуземье и напишите собственную легенду.'],
  ['The Witcher 3: Wild Hunt', 'PC · Steam', 'RPG', 899, 1799, '−50%', 'teal', 'Станьте Геральтом из Ривии в мире, полном моральных выборов.'],
  ['Подбор игры в подарок', 'Персональная подборка', 'Услуги', 299, null, 'Подарок', 'teal', 'Подберём игру по настроению, жанру и платформе — особенно для подарка.'],
  ['Sekiro: Shadows Die Twice', 'PC · Steam', 'Экшены', 1999, 2999, '−33%', 'red', 'Проверьте себя в напряжённом приключении о чести и возмездии.'],
  ['Hades', 'PC · Steam', 'Инди', 899, 1299, '−31%', 'orange', 'Бросьте вызов богу мёртвых в стремительном приключении по мифам Древней Греции.'],
  ['Disco Elysium — The Final Cut', 'PC · Steam', 'RPG', 749, 1499, '−50%', 'blue', 'Расследуйте убийство и соберите себя заново в необычной ролевой игре.'],
  ['Resident Evil 4', 'PC · Steam', 'Экшены', 1799, 2499, '−28%', 'green', 'Классика выживания возвращается с новым взглядом и знакомой историей.'],
  ['Control Ultimate Edition', 'PC · Steam', 'Приключения', 999, 1999, '−50%', 'violet', 'Исследуйте Старейший дом и его необъяснимые тайны.'],
  ['It Takes Two', 'PC · Steam', 'Приключения', 1499, 1999, 'Вдвоём веселее', 'teal', 'Кооперативное приключение, которое лучше проходить вместе.'],
  ['No Man’s Sky', 'PC · Steam', 'Приключения', 2199, 2999, 'Открытый космос', 'violet', 'Отправляйтесь исследовать бесконечную вселенную в своём темпе.'],
];
const insertProduct = db.prepare('INSERT INTO products (title, platform, category, price, old_price, badge, color, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
transaction(() => seed.forEach((row) => {
  if (!db.prepare('SELECT id FROM products WHERE title=?').get(row[0])) insertProduct.run(...row);
}));
const productDetails = [
  ['Baldur’s Gate 3',2023,'Собери отряд, исследуй Забытые Королевства и решай, кем стать в истории, где выбор меняет судьбы спутников.','Windows 10 · Intel i5-4690 / AMD FX-8350\n8 ГБ RAM · GTX 970 / RX 480\n150 ГБ на SSD'],
  ['Hogwarts Legacy',2023,'Отправься в Хогвартс конца XIX века, изучай магию и раскрой тайну, которая может изменить волшебный мир.','Windows 10 · Intel i5-6600 / Ryzen 5 1400\n16 ГБ RAM · GTX 960 4 ГБ / RX 470 4 ГБ\n85 ГБ'],
  ['Cyberpunk 2077',2020,'Стань наёмником Ви в Найт-Сити — огромном городе будущего, где технологии, корпорации и личные решения переплетаются.','Windows 10 · Intel i7-6700 / Ryzen 5 1600\n12 ГБ RAM · GTX 1060 6 ГБ / RX 580 8 ГБ\n70 ГБ на SSD'],
  ['Stardew Valley',2016,'Начни новую жизнь в тихой долине: обустраивай ферму, знакомься с жителями и открывай местные тайны.','Windows Vista или новее · процессор 2 ГГц\n2 ГБ RAM · видеопамять 256 МБ\n500 МБ'],
  ['Elden Ring',2022,'Исследуй Междуземье, сражайся с его обитателями и собери собственную легенду в открытом мире от FromSoftware.','Windows 10 · Intel i5-8400 / Ryzen 3 3300X\n12 ГБ RAM · GTX 1060 3 ГБ / RX 580 4 ГБ\n60 ГБ'],
  ['The Witcher 3: Wild Hunt',2015,'Отыщи Цири в мире, где решения редко бывают простыми, а за каждым контрактом скрывается своя история.','Windows 11 64-bit · Intel i5-8400 / Ryzen 5 2600\n12 ГБ RAM · GTX 1660 / RX 5500 XT 8 ГБ\n60 ГБ на SSD'],
  ['Sekiro: Shadows Die Twice',2019,'В роли воина-сякэя верни похищенного господина и восстанови честь в суровой истории о мести.','Windows 7/8/10 64-bit · Intel i3-2100 / AMD FX-6300\n4 ГБ RAM · GTX 760 / Radeon HD 7950\n25 ГБ'],
  ['Hades',2020,'Пробейся из подземного царства на Олимп, встречай богов и становись сильнее с каждой новой попыткой.','Windows 7 SP1 · двухъядерный процессор 2,4 ГГц\n4 ГБ RAM · видеопамять 1 ГБ, DirectX 10\n15 ГБ'],
  ['Disco Elysium — The Final Cut',2019,'Расследуй убийство в городе Ревашоль: характер детектива, его навыки и разговоры определяют ход дела.','Windows 7 · Intel Core 2 Duo\n2 ГБ RAM · видеокарта с 512 МБ, DirectX 11\n20 ГБ'],
  ['Resident Evil 4',2023,'Леон отправляется в отдалённую деревню на поиски похищенной дочери президента — и обнаруживает, что с местными что-то не так.','Windows 10 64-bit · Ryzen 3 1200 / Intel i5-7500\n8 ГБ RAM · RX 560 4 ГБ / GTX 1050 Ti 4 ГБ\n70 ГБ'],
  ['Control Ultimate Edition',2019,'Возглавь Федеральное бюро контроля и исследуй Старейший дом — здание, которое постоянно меняется и нарушает законы реальности.','Windows 7 64-bit · Intel i5-4690 / AMD FX-4350\n8 ГБ RAM · GTX 780 / Radeon R9 280X\n42 ГБ'],
  ['It Takes Two',2021,'Коди и Мэй проходят череду фантастических испытаний, чтобы научиться снова действовать вместе.','Windows 8.1/10 64-bit · Intel i3-2100T / AMD FX-6100\n8 ГБ RAM · GTX 660 / Radeon R7 260x\n50 ГБ'],
  ['No Man’s Sky',2016,'Исследуй процедурно созданную вселенную, открывай планеты, строй базы и выбирай собственный маршрут.','Windows 10/11 64-bit · Intel Core i3\n8 ГБ RAM · GTX 1060 3 ГБ / RX 470 4 ГБ\n15 ГБ'],
];
const saveProductDetails = db.prepare('UPDATE products SET release_year=?,synopsis=?,requirements=? WHERE title=? AND release_year IS NULL');
transaction(() => productDetails.forEach(([title,year,synopsis,requirements]) => saveProductDetails.run(year,synopsis,requirements,title)));

const adminEmail = process.env.ADMIN_EMAIL || 'admin@pixelkey.local';
const adminPassword = process.env.ADMIN_PASSWORD || 'pixelkey123';
if (db.prepare('SELECT COUNT(*) AS n FROM admins').get().n === 0) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(adminPassword, salt, 64).toString('hex');
  db.prepare('INSERT INTO admins (email, salt, password_hash) VALUES (?, ?, ?)').run(adminEmail, salt, hash);
}

const sessions = new Map();
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
function send(res, status, body, type = 'application/json; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...headers });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = ''; req.on('data', (chunk) => { data += chunk; if (data.length > 100_000) reject(new Error('Слишком большой запрос')); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { reject(new Error('Некорректный JSON')); } });
    req.on('error', reject);
  });
}
function sessionFor(req) {
  const token = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith('pixelkey_session='))?.slice('pixelkey_session='.length);
  const session = token && sessions.get(token);
  if (!session || session.expires < Date.now()) { if (token) sessions.delete(token); return null; }
  return session;
}
function requireAdmin(req, res) {
  if (sessionFor(req)?.role !== 'admin') { send(res, 401, { error: 'Нужно войти в админ-панель' }); return false; }
  return true;
}
function createSession(res, user, role) {
  const token = crypto.randomBytes(32).toString('hex');
  const userData = role === 'customer' ? { id: user.id, nickname: user.nickname } : {};
  sessions.set(token, { ...userData, role, email: user.email, expires: Date.now() + 8 * 60 * 60 * 1000 });
  return { 'Set-Cookie': `pixelkey_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800` };
}
function passwordMatches(user, password) {
  const submitted = crypto.scryptSync(String(password || ''), user?.salt || 'pixelkey-fixed-salt', 64);
  const expected = user ? Buffer.from(user.password_hash, 'hex') : Buffer.alloc(64);
  return crypto.timingSafeEqual(submitted, expected) && Boolean(user);
}
let ratesCache = { USD:82.2732, EUR:90.2948, date:'28.11.2026', fetched:0 };
async function getCurrencyRates() {
  if (Date.now() - ratesCache.fetched < 12 * 60 * 60 * 1000) return ratesCache;
  try {
    const response = await fetch('https://www.cbr.ru/scripts/XML_daily.asp', { signal:AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Rate source unavailable');
    const xml = await response.text();
    const rate = code => {
      const block = xml.match(new RegExp(`<Valute[^>]*>.*?<CharCode>${code}</CharCode>.*?<Value>(.*?)</Value>.*?</Valute>`, 's'))?.[1];
      return block ? Number(block.replace(',', '.')) : null;
    };
    const usd=rate('USD'),eur=rate('EUR');
    if(usd>0&&eur>0){ratesCache={USD:usd,EUR:eur,date:new Date().toLocaleDateString('ru-RU'),fetched:Date.now()};}
  } catch { /* fallback rates keep currency display available offline */ }
  return ratesCache;
}
function validEmail(value) { return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 180; }
function productInput(body) {
  const title = String(body.title || '').trim();
  const platform = String(body.platform || '').trim();
  const category = String(body.category || 'Игра').trim();
  const description = String(body.description || '').trim();
  const price = Number(body.price);
  const enteredOldPrice = body.old_price === '' || body.old_price == null ? null : Number(body.old_price);
  const enteredYear = body.release_year === '' || body.release_year == null ? null : Number(body.release_year);
  const synopsis = String(body.synopsis || description).trim();
  const requirements = String(body.requirements || '').trim();
  const colors = ['violet', 'blue', 'orange', 'green', 'red', 'teal'];
  if (!title || title.length > 100 || !platform || platform.length > 60 || !category || category.length > 40 || !description || description.length > 500 || !Number.isInteger(price) || price < 1 || price > 1_000_000 || (enteredOldPrice !== null && (!Number.isInteger(enteredOldPrice) || enteredOldPrice < 1 || enteredOldPrice > 1_000_000)) || (enteredYear !== null && (!Number.isInteger(enteredYear) || enteredYear < 1970 || enteredYear > 2100)) || synopsis.length > 1000 || requirements.length > 1000) throw new Error('Проверьте название, платформу, описание и цену.');
  const oldPrice = enteredOldPrice !== null && enteredOldPrice > price ? enteredOldPrice : null;
  return { title, platform, category, price, old_price: oldPrice, badge: String(body.badge || '').trim().slice(0, 30), color: colors.includes(body.color) ? body.color : 'violet', description, release_year: enteredYear, synopsis, requirements, active: body.active === false || body.active === 0 ? 0 : 1 };
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = url.pathname;
  if (req.method === 'GET' && route === '/api/products') return send(res, 200, db.prepare('SELECT id,title,platform,category,price,old_price,badge,color,description,release_year,synopsis,requirements FROM products WHERE active=1 ORDER BY id').all());
  if (req.method === 'GET' && route === '/api/rates') return send(res,200,await getCurrencyRates());
  if (req.method === 'POST' && route === '/api/newsletter') {
    const body=await readJson(req),email=String(body.email||'').trim().toLowerCase();
    if(!validEmail(email))return send(res,400,{error:'Укажи корректный адрес почты.'});
    try{db.prepare('INSERT INTO newsletter_subscribers (email) VALUES (?)').run(email)}catch{return send(res,409,{error:'Эта почта уже подписана.'})}
    return send(res,201,{ok:true});
  }
  if (req.method === 'GET' && route === '/api/auth/session') {
    const session = sessionFor(req);
    return send(res, 200, session ? { authenticated: true, role: session.role, email: session.email, nickname: session.nickname || '' } : { authenticated: false });
  }
  if (req.method === 'POST' && route === '/api/auth/register') {
    const body = await readJson(req);
    const nickname = String(body.nickname || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (nickname.length < 2 || nickname.length > 30 || !/^[\p{L}\p{N}_ -]+$/u.test(nickname)) return send(res, 400, { error: 'Ник должен быть длиной 2–30 символов.' });
    if (!validEmail(email)) return send(res, 400, { error: 'Укажи корректную почту.' });
    if (password.length < 8 || password.length > 100) return send(res, 400, { error: 'Пароль должен быть длиной от 8 символов.' });
    if (db.prepare('SELECT id FROM customers WHERE lower(email)=?').get(email) || db.prepare('SELECT id FROM admins WHERE lower(email)=?').get(email)) return send(res, 409, { error: 'Аккаунт с такой почтой уже существует.' });
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
    const result = db.prepare('INSERT INTO customers (nickname,email,salt,password_hash) VALUES (?,?,?,?)').run(nickname,email,salt,passwordHash);
    const id = Number(result.lastInsertRowid);
    db.prepare('UPDATE orders SET customer_id=? WHERE lower(email)=? AND customer_id IS NULL').run(id,email);
    const headers = createSession(res,{id,nickname,email},'customer');
    return send(res,201,{ok:true,role:'customer',email,nickname},'application/json; charset=utf-8',headers);
  }
  if (req.method === 'POST' && route === '/api/auth/login') {
    const body = await readJson(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const admin = db.prepare('SELECT * FROM admins WHERE lower(email)=?').get(email);
    if (passwordMatches(admin,password)) return send(res,200,{ok:true,role:'admin',email:admin.email},'application/json; charset=utf-8',createSession(res,admin,'admin'));
    const customer = db.prepare('SELECT * FROM customers WHERE lower(email)=?').get(email);
    if (passwordMatches(customer,password)) return send(res,200,{ok:true,role:'customer',email:customer.email,nickname:customer.nickname},'application/json; charset=utf-8',createSession(res,customer,'customer'));
    return send(res,401,{error:'Почта или пароль не подошли.'});
  }
  if (req.method === 'POST' && route === '/api/auth/logout') {
    const token=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('pixelkey_session='))?.slice('pixelkey_session='.length);
    if(token)sessions.delete(token);
    return send(res,200,{ok:true},'application/json; charset=utf-8',{'Set-Cookie':'pixelkey_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'});
  }
  if (req.method === 'GET' && route === '/api/account/orders') {
    const session = sessionFor(req);
    if (session?.role !== 'customer') return send(res,401,{error:'Войди в покупательский аккаунт.'});
    const orders = db.prepare('SELECT * FROM orders WHERE customer_id=? OR lower(email)=? ORDER BY id DESC LIMIT 100').all(session.id,session.email);
    const getItems = db.prepare('SELECT title,price,quantity FROM order_items WHERE order_id=?');
    return send(res,200,orders.map(order=>({...order,items:getItems.all(order.id)})));
  }
  if (req.method === 'POST' && route === '/api/orders') {
    const body = await readJson(req);
    const account = sessionFor(req);
    const email = account?.role === 'customer' ? account.email : String(body.email || '').trim().toLowerCase();
    if (!validEmail(email) || !Array.isArray(body.items) || !body.items.length || body.items.length > 20) return send(res, 400, { error: 'Проверь почту и товары в корзине.' });
    const aggregated = new Map();
    for (const item of body.items) {
      const id = Number(item.id), quantity = Number(item.quantity);
      if (!Number.isInteger(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 5) return send(res, 400, { error: 'Некорректное количество товара.' });
      aggregated.set(id, Math.min(5, (aggregated.get(id) || 0) + quantity));
    }
    const lines = [];
    for (const [id, quantity] of aggregated) {
      const product = db.prepare('SELECT id,title,price FROM products WHERE id=? AND active=1').get(id);
      if (!product) return send(res, 400, { error: 'Один из товаров больше недоступен.' });
      lines.push({ ...product, quantity });
    }
    const total = lines.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const orderId = transaction(() => {
      const nickname = account?.role === 'customer' ? account.nickname : '';
      const customerId = account?.role === 'customer' ? account.id : null;
      const result = db.prepare('INSERT INTO orders (customer_name,email,total,status,customer_id) VALUES (?,?,?,?,?)').run(nickname,email,total,'Оплачен',customerId);
      const add = db.prepare('INSERT INTO order_items (order_id,product_id,title,price,quantity) VALUES (?,?,?,?,?)');
      for (const item of lines) add.run(result.lastInsertRowid, item.id, item.title, item.price, item.quantity);
      return Number(result.lastInsertRowid);
    });
    return send(res, 201, { ok: true, orderId, total });
  }
  if (req.method === 'GET' && route === '/api/admin/session') { const session=sessionFor(req); return send(res, 200, { authenticated: session?.role==='admin', email:session?.role==='admin'?session.email:'' }); }
  if (req.method === 'POST' && route === '/api/admin/login') {
    const body = await readJson(req);
    const email = String(body.email || '').trim().toLowerCase();
    const user = db.prepare('SELECT * FROM admins WHERE lower(email)=?').get(email);
    if (!passwordMatches(user,body.password)) return send(res, 401, { error: 'Неверная почта или пароль.' });
    return send(res, 200, { ok: true, email: user.email, role:'admin' }, 'application/json; charset=utf-8', createSession(res,user,'admin'));
  }
  if (req.method === 'POST' && route === '/api/admin/logout') {
    const token = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith('pixelkey_session='))?.slice('pixelkey_session='.length);
    if (token) sessions.delete(token);
    return send(res, 200, { ok: true }, 'application/json; charset=utf-8', { 'Set-Cookie': 'pixelkey_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' });
  }
  if (route.startsWith('/api/admin/')) {
    if (!requireAdmin(req, res)) return;
    if (req.method === 'GET' && route === '/api/admin/products') return send(res, 200, db.prepare('SELECT * FROM products ORDER BY id DESC').all());
    if (req.method === 'POST' && route === '/api/admin/products') {
      let p; try { p = productInput(await readJson(req)); } catch (error) { return send(res,400,{error:error.message}); }
      const result = db.prepare('INSERT INTO products (title,platform,category,price,old_price,badge,color,description,release_year,synopsis,requirements,active) VALUES (@title,@platform,@category,@price,@old_price,@badge,@color,@description,@release_year,@synopsis,@requirements,@active)').run(p);
      return send(res, 201, { id: Number(result.lastInsertRowid) });
    }
    const productMatch = route.match(/^\/api\/admin\/products\/(\d+)$/);
    if (productMatch && req.method === 'PUT') {
      let p; try { p = productInput(await readJson(req)); } catch (error) { return send(res,400,{error:error.message}); }
      const result = db.prepare('UPDATE products SET title=@title,platform=@platform,category=@category,price=@price,old_price=@old_price,badge=@badge,color=@color,description=@description,release_year=@release_year,synopsis=@synopsis,requirements=@requirements,active=@active WHERE id=@id').run({ ...p, id: Number(productMatch[1]) });
      return result.changes ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Товар не найден.' });
    }
    if (productMatch && req.method === 'DELETE') {
      const id = Number(productMatch[1]);
      const exists = db.prepare('SELECT id FROM products WHERE id=?').get(id);
      if (!exists) return send(res, 404, { error: 'Товар не найден.' });
      const hasOrders = db.prepare('SELECT COUNT(*) AS n FROM order_items WHERE product_id=?').get(id).n > 0;
      if (hasOrders) db.prepare('UPDATE products SET active=0 WHERE id=?').run(id);
      else db.prepare('DELETE FROM products WHERE id=?').run(id);
      return send(res, 200, { ok: true, archived: hasOrders });
    }
    if (req.method === 'GET' && route === '/api/admin/orders') {
      const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all();
      const items = db.prepare('SELECT title,price,quantity FROM order_items WHERE order_id=?');
      return send(res, 200, orders.map(order => ({ ...order, items: items.all(order.id) })));
    }
    if (req.method === 'POST' && route === '/api/admin/orders/mark-read') {
      db.prepare('UPDATE orders SET is_read=1 WHERE is_read=0').run();
      return send(res,200,{ok:true});
    }
    const orderMatch = route.match(/^\/api\/admin\/orders\/(\d+)$/);
    if (orderMatch && req.method === 'PATCH') {
      const { status } = await readJson(req);
      const allowed = ['Новый', 'Оплачен', 'В работе', 'Выполнен', 'Отменён'];
      if (!allowed.includes(status)) return send(res, 400, { error: 'Недопустимый статус.' });
      const result = db.prepare('UPDATE orders SET status=? WHERE id=?').run(status, Number(orderMatch[1]));
      return result.changes ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Заказ не найден.' });
    }
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'Метод не поддерживается.' });
  let file = route === '/' ? 'index.html' : route === '/admin' ? 'admin.html' : route === '/faq' ? 'faq.html' : route.slice(1);
  const target = path.resolve(PUBLIC, file);
  if (!target.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'Доступ запрещён.' });
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return send(res, 404, 'Страница не найдена', 'text/plain; charset=utf-8');
  return send(res, 200, fs.readFileSync(target), mime[path.extname(target)] || 'application/octet-stream');
}

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) send(res, 500, { error: 'Не удалось обработать запрос.' });
    else res.end();
  });
}).listen(port, host, () => {
  console.log(`PIXELKEY запущен: http://localhost:${port}`);
  if (host === '0.0.0.0' || host === '::') console.log('Для других устройств в этой Wi-Fi сети используйте IPv4-адрес этого компьютера и порт ' + port + '.');
});
