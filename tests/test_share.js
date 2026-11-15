// 結算畫面「分享成績」＋「從分享進來」記號（ref）
// 測：按鈕位置（再玩一次之後、主選單之前）／0 分不顯示／一句話（暱稱有無 × 西英中 × 繁簡）／連結／
//     系統分享（成功、玩家關掉、出錯）／複製備案（成功、失敗）／連點只送一次／
//     ?ref= 進來 → visits、plays 紀錄帶 ref，沒有就不帶，不合格的值忽略，暫存壞掉不出錯
const H = require('./helpers');
const { ok, open, txt } = H;
const URL_SHARE = 'https://wangchiapin.github.io/pop-colores-numeros/?ref=share';
const STUB = `(m) => {
  window.__shared=[];window.__copied=[];
  const def=(k,v)=>Object.defineProperty(navigator,k,{value:v,configurable:true});
  def('share',(m==='none'||m==='copyfail')?undefined:async d=>{window.__shared.push(d);
    if(m==='abort'){const e=new Error('c');e.name='AbortError';throw e;}
    if(m==='error'){const e=new Error('b');e.name='NotAllowedError';throw e;}});
  def('clipboard',m==='copyfail'?{writeText:async()=>{throw new Error('no');}}:{writeText:async s=>{window.__copied.push(s);}});
  if(m==='copyfail')document.execCommand=()=>false;
}`;
async function toOver(page, { score = 120, name = 'Ana', stub = 'ok' } = {}){
  await H.startStd(page);
  await page.evaluate("(" + STUB + ")(" + JSON.stringify(stub) + ")");
  await page.evaluate(([sc, nm]) => { S.score = sc; S.stuName = nm; finish(false); }, [score, name]);
  await page.waitForSelector('#over:not(.hide)');
}
const label = page => page.$eval('#shareBtn', e => e.innerText.replace(/\s+/g, ' ').trim());

(async () => {
  const browser = await H.chromium.launch();

  console.log('\n[S1] 按鈕位置與顯示條件');
  { const { page, ctx, errors } = await open(browser);
    await toOver(page);
    const order = await page.$$eval('#over .card > button', es => es.map(e => e.id || e.getAttribute('onclick')));
    const i = order.indexOf('shareBtn');
    ok(i > 0 && order[i - 1] === 'startGame()' && order[i + 1] === 'leaveGame()', '分享鈕在「再玩一次」之後、「主選單」之前', order);
    ok(await page.$eval('#shareBtn', e => !e.classList.contains('btn-restart') && getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)' && getComputedStyle(e).borderTopWidth === '2px'), '空心外框樣式（白底、2px 框）');
    ok(await label(page) === '分享成績 Compartir resultado', '按鈕文字', await label(page));
    ok(errors.length === 0, '沒有程式錯誤', errors); await ctx.close(); }
  { const { page, ctx } = await open(browser);
    await toOver(page, { score: 0 });
    ok(await page.$('#shareBtn') === null, '0 分不顯示');
    await page.evaluate(() => { S.score = -5; finish(false); });
    ok(await page.$('#shareBtn') === null, '負分不顯示'); await ctx.close(); }

  console.log('\n[S2] 一句話：暱稱有無 × 語言 × 繁簡');
  const cases = [
    ['es', 'trad', 'Ana', '¡Soy Ana y saqué 120 puntos en 色數消消樂 (Pop Colores y Números)! ¿Puedes superarme?'],
    ['es', 'trad', '', '¡Saqué 120 puntos en 色數消消樂 (Pop Colores y Números)! ¿Puedes superarme?'],
    ['en', 'trad', 'Ana', 'I’m Ana and I scored 120 in 色數消消樂 (Pop Colores y Números)! Can you beat me?'],
    ['en', 'trad', '', 'I scored 120 in 色數消消樂 (Pop Colores y Números)! Can you beat me?'],
    ['zh', 'trad', 'Ana', '我是Ana，在色數消消樂拿到 120 分！你能超過我嗎？'],
    ['zh', 'trad', '', '我在色數消消樂拿到 120 分！你能超過我嗎？'],
    ['zh', 'simp', 'Ana', '我是Ana，在色数消消乐拿到 120 分！你能超过我吗？'],
    ['zh', 'simp', '', '我在色数消消乐拿到 120 分！你能超过我吗？'],
    ['es', 'simp', 'Ana', '¡Soy Ana y saqué 120 puntos en 色数消消乐 (Pop Colores y Números)! ¿Puedes superarme?'],
  ];
  for(const [lang, script, nick, want] of cases){
    const { page, ctx } = await open(browser, { ls: { [H.KEY]: JSON.stringify({ v: 1, script, lang, phon: 'pinyin', rate: 'normal' }) } });
    await toOver(page, { name: nick });
    const got = await page.evaluate(() => shareMessage());
    ok(got === want, `一句話 ${lang}/${script}/${nick ? '有暱稱' : '無暱稱'}`, got);
    await ctx.close();
  }
  { const { page, ctx } = await open(browser, { ls: { [H.KEY]: JSON.stringify({ v: 1, script: 'simp', lang: 'en', phon: 'pinyin', rate: 'normal' }) } });
    await toOver(page);
    ok(await label(page) === '分享成绩 Share my score', '按鈕文字跟著語言與繁簡', await label(page)); await ctx.close(); }

  console.log('\n[S3] 按下去：系統分享／玩家關掉／出錯／不支援／複製失敗／連點');
  async function press(stub){ const r = await open(browser); await toOver(r.page, { stub }); await r.page.click('#shareBtn'); await r.page.waitForTimeout(250); return r; }
  { const { page, ctx, errors } = await press('ok');
    const sh = await page.evaluate(() => window.__shared);
    ok(sh.length === 1 && sh[0].url === URL_SHARE, '系統分享：連結是公開頁加 ?ref=share', sh);
    ok(sh[0] && sh[0].text.includes('120') && sh[0].title === '色數消消樂 · Pop Colores y Números', '系統分享：一句話與標題', sh);
    ok((await page.evaluate(() => window.__copied)).length === 0 && await label(page) === '分享成績 Compartir resultado', '成功時不複製、按鈕文字不變');
    ok(errors.length === 0, '沒有程式錯誤', errors); await ctx.close(); }
  { const { page, ctx } = await press('abort');
    ok((await page.evaluate(() => window.__copied)).length === 0 && await label(page) === '分享成績 Compartir resultado', '玩家關掉選單：什麼都不做'); await ctx.close(); }
  { const { page, ctx } = await press('error');
    const cp = await page.evaluate(() => window.__copied);
    ok(cp.length === 1 && cp[0].endsWith('\n' + URL_SHARE) && cp[0].includes('120'), '分享出錯：改複製「一句話＋連結」', cp);
    ok(await label(page) === '已複製，可以貼給朋友 Copiado, ¡pégalo a un amigo!', '顯示已複製', await label(page));
    await page.waitForTimeout(2400);
    ok(await label(page) === '分享成績 Compartir resultado', '2 秒後復原', await label(page)); await ctx.close(); }
  { const { page, ctx } = await press('none');
    ok((await page.evaluate(() => window.__copied)).length === 1, '不支援分享選單：改複製'); await ctx.close(); }
  { const { page, ctx, errors } = await press('copyfail');
    ok(await label(page) === '複製失敗 No se pudo copiar' && errors.length === 0, '複製也失敗：顯示失敗、不出錯', await label(page)); await ctx.close(); }
  { const { page, ctx } = await open(browser); await toOver(page);
    await page.evaluate(() => { document.getElementById('shareBtn').click(); document.getElementById('shareBtn').click(); }); await page.waitForTimeout(250);
    ok((await page.evaluate(() => window.__shared)).length === 1, '連點兩下只送一次'); await ctx.close(); }
  { const { page, ctx } = await open(browser); await toOver(page);
    await page.click('#over button[onclick="startGame()"]'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !!S && !S.ended), '按「再玩一次」仍然正常開新局'); await ctx.close(); }

  console.log('\n[R] 從分享進來的記號（ref）寫進 visits／plays');
  const recs = page => page.evaluate(() => { const D = window.__DATA, o = { v: [], p: [] }; Object.keys(D).forEach(k => { if(k.startsWith('visits/')) o.v.push(D[k]); if(k.startsWith('plays/')) o.p.push(D[k]); }); return o; });
  async function played(qs, init){
    const r = await open(browser, { qs, ls: null });
    if(init) await r.page.evaluate(init);
    await H.startStd(r.page); await r.page.waitForTimeout(3000);
    r.rec = await recs(r.page); return r;
  }
  { const r = await played('?ref=share');
    ok(r.rec.v.length === 1 && r.rec.v[0].ref === 'share' && r.rec.v[0].game === 'pop', '?ref=share：訪客紀錄帶 ref', r.rec.v);
    ok(r.rec.p.length === 1 && r.rec.p[0].ref === 'share', '?ref=share：遊玩紀錄帶 ref', r.rec.p);
    ok(r.errors.length === 0, '沒有程式錯誤', r.errors); await r.ctx.close(); }
  { const r = await played('');
    ok(r.rec.v.length === 1 && !('ref' in r.rec.v[0]) && r.rec.p.length === 1 && !('ref' in r.rec.p[0]), '沒有 ref：紀錄不帶 ref 欄位', r.rec); await r.ctx.close(); }
  for(const [q, want] of [['?ref=SHARE', 'share'], ['?ref=Ig_story-1', 'ig_story-1'], ['?ref=' + 'a'.repeat(17), null], ['?ref=', null], ['?ref=a%20b', null], ['?ref=%3Cscript%3E', null], ['?ref=a.b', null]]){
    const r = await played(q);
    const v = r.rec.v[0] || {};
    ok(want === null ? !('ref' in v) : v.ref === want, `ref 參數 ${q} → ${want}`, v); await r.ctx.close();
  }
  { const r = await open(browser, { qs: '' });
    await r.page.evaluate(() => sessionStorage.setItem('hg.ref', 'share')); await r.page.reload(); await r.page.waitForTimeout(300);
    await H.startStd(r.page); await r.page.waitForTimeout(3000);
    const rec = await recs(r.page);
    ok(rec.v[0] && rec.v[0].ref === 'share' && rec.p[0] && rec.p[0].ref === 'share', '網址沒有 ref、分頁暫存有 → 也帶', rec); await r.ctx.close(); }

  await browser.close();
  const c = H.counts(); console.log('\n通過 ' + c.pass + '，失敗 ' + c.fail); process.exit(c.fail ? 1 : 0);
})();
