const Atlas950PartBinding = (() => {
  const parts = new Map([
    ['compute-cabinet', { anatomy: 1, explorer: 'rack' }],
    ['compute-drawer', { anatomy: 2, explorer: 'compute' }],
    ['950dt-package', { anatomy: 4, explorer: 'npu-package' }]
  ]);

  return Object.freeze({
    targetFor(search, surface) {
      const part = parts.get(new URLSearchParams(search).get('part'));
      return part && Object.hasOwn(part, surface) ? part[surface] : null;
    }
  });
})();
