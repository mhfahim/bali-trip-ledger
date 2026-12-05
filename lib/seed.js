// Starter entries copied from the phone note, offered once at first setup.
export function seed(ownerName) {
  const people = [{ id: 'me', name: ownerName }, { id: 'kunjan', name: 'Kunjan' }, { id: 'nakshi', name: 'Nakshi' }];
  const only = (...ids) => ({ mode: 'only', ids });
  const all = { mode: 'all', ids: [] };
  const exceptN = { mode: 'except', ids: ['nakshi'] };
  const note = 'From phone note';
  const rows = [
    ['n01', '2026-12-01T12:00', 'Paid for Kunjan', 1100, 'BDT', 'city', only('kunjan')],
    ['n02', '2026-12-04T12:00', 'Paid for Kunjan', 513, 'BDT', 'city', only('kunjan')],
    ['n03', '2026-12-04T12:05', 'Paid for Kunjan', 239, 'BDT', 'city', only('kunjan')],
    ['n04', '2026-12-03T20:00', 'Grab', 9.32, 'USD', 'ebl', only('kunjan', 'nakshi')],
    ['n05', '2026-12-03T20:10', 'Water', 99, 'BDT', 'city', only('kunjan', 'nakshi')],
    ['n06', '2026-12-03T20:30', 'Dinner', 8.32, 'USD', 'ebl', all],
    ['n07', '2026-12-03T21:30', 'Grab to Red Ruby', 5.75, 'USD', 'ebl', exceptN],
    ['n08', '2026-12-03T22:30', 'Grab to Fish Market', 4.72, 'USD', 'ebl', exceptN],
    ['n09', '2026-12-03T23:30', "McDonald's food", 25.73, 'USD', 'ebl', all],
    ['n10', '2026-12-03T23:45', 'Water at Melasti beach (EBL part)', 1.69, 'USD', 'ebl', all],
    ['n11', '2026-12-03T23:46', 'Water at Melasti beach (City part)', 206.49, 'BDT', 'city', all],
  ];
  const entries = rows.map(([id, date, what, amt, cur, card, split]) => ({
    id, date, what, amt, cur, card, split, note, payer: 'me', custom: null, src: null,
    chUSD: cur === 'USD' ? amt : null, chBDT: cur === 'BDT' ? amt : null,
  }));
  return { people, entries };
}
