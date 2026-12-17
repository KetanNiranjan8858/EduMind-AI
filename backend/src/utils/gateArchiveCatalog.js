export const gateArchive = Array.from({ length: 9 }, (_, i) => i + 2016).flatMap(year =>
  ([2016, 2017, 2021, 2024].includes(year) ? ['CS1', 'CS2'] : ['CS']).map(set => ({ year, set })));
