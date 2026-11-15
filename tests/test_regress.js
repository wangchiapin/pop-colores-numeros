// 2026-11-15 補的回歸測試：答對／愛心用完的等待時間內回主選單不會出程式錯誤
// 用法：node tests/run.js
const H = require('./helpers');
const { ok, open } = H;
const link = hearts => '?t=' + H.b64url({ mode: 'A', rows: 3, cols: 3, hearts, ids: ['red', 'blue', 'green'] });

(async () => {
  const browser = await H.chromium.launch();

  console.log('\n[R1] 答對後馬上回主選單：不會出程式錯誤');
  { const { page, ctx, errors } = await open(browser, { qs: link(3) });
    await page.waitForFunction(() => screen === 'link'); await H.startStd(page);
    await H.answerA(page);
    await page.evaluate(() => leaveGame());          // 答對後 650ms 內離開
    await page.waitForTimeout(1000);
    ok(errors.length === 0, '沒有程式錯誤', errors);
    ok(await page.evaluate(() => S === null), '已回到選單（沒有被偷偷開新題）');
    await ctx.close(); }

  console.log('\n[R2] 愛心用完的 0.6 秒內回主選單 / 重新開始：不會出程式錯誤');
  { const { page, ctx, errors } = await open(browser, { qs: link(1) });
    await page.waitForFunction(() => screen === 'link'); await H.startStd(page);
    await H.answerA(page, { correct: false });       // 愛心 1 → 0，0.6 秒後結算
    await page.evaluate(() => leaveGame());
    await page.waitForTimeout(1000);
    ok(errors.length === 0, '沒有程式錯誤', errors);
    ok(await page.$('#over:not(.hide)') === null, '沒有跳出結算畫面');
    await ctx.close(); }

  await browser.close();
  const c = H.counts();
  console.log('\n通過 ' + c.pass + '，失敗 ' + c.fail);
  process.exit(c.fail ? 1 : 0);
})();
