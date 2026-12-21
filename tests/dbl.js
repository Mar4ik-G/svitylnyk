const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async ({ control, quitSafely }) => {
  const wc = control().webContents;
  const js = c => wc.executeJavaScript(`(async () => { ${c} })()`);
  await js(`closeHelp(); setTab('bible'); await goToRef('Пс 119'); sel = selEnd = -1; renderSlides();`);
  for (const target of [3, 40, 90, 150, 170]) {
    await js(`$('slides').children[${target}].scrollIntoView({ block: 'center' })`); await sleep(300);
    const p = await js(`const r = $('slides').children[${target}].getBoundingClientRect(); return [Math.round(r.left + 60), Math.round(r.top + r.height / 2), $('slides').scrollTop]`);
    const ev = (type, cc) => wc.sendInputEvent({ type, x: p[0], y: p[1], button: 'left', clickCount: cc });
    ev('mouseDown', 1); ev('mouseUp', 1); await sleep(90); ev('mouseDown', 2); ev('mouseUp', 2); await sleep(600);
    console.log('DBL target', target, '→ live', await js(`return live.index`), 'scroll before', p[2], 'after', await js(`return $('slides').scrollTop`));
  }
  await quitSafely();
};
