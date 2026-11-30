(() => {
  const amount = document.getElementById('giving-amount');
  const weight = document.getElementById('giving-weight');
  const error = document.getElementById('amount-error');
  const currency = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});
  const rows = ['giving-fee', 'giving-first', 'giving-second', 'giving-net'].map(id => document.getElementById(id));

  function update() {
    const raw = amount.value.trim();
    const parts = raw.split('.');
    const cents = Number(parts[0]) * 100 + Number((parts[1] || '').padEnd(2,'0'));
    const valid = /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw) && cents > 0 && Number.isSafeInteger(cents * 100 + 50);
    amount.setAttribute('aria-invalid', String(!valid));
    error.hidden = valid;
    document.getElementById('giving-percent').value = weight.value + '%';
    weight.setAttribute('aria-valuetext', weight.value + '% to Campaign A');
    if (!valid) {
      rows.forEach(row => { row.textContent = '—'; });
      return;
    }
    const fee = Math.round(cents * 5 / 100);
    const net = cents - fee;
    const first = Math.round(net * Number(weight.value) / 100);
    const values = [fee, first, net - first, net];
    rows.forEach((row,i) => { row.textContent = currency.format(values[i] / 100); });
  }
  amount.addEventListener('input', update);
  weight.addEventListener('input', update);
  document.getElementById('giving-inputs').hidden = false;
  update();
})();
