// Keep Tailwind opacity utilities in sync with the active CSS theme.
const roles = [
  'canvas', 'paper', 'ink', 'body', 'muted', 'line', 'edge', 'brand', 'button', 'hover', 'wash',
  'mint', 'mint-ink', 'mint-wash', 'mint-edge', 'amber', 'amber-ink', 'amber-wash', 'amber-edge',
  'rose', 'error', 'error-wash', 'error-edge', 'navy',
];

export default Object.fromEntries(roles.map(role => [
  role,
  ({ opacityValue }) => {
    const value = 'var(--' + role + ')';
    if (opacityValue == null || opacityValue === '1' || String(opacityValue).startsWith('var(--tw-')) return value;
    return 'color-mix(in srgb, ' + value + ' calc(' + opacityValue + ' * 100%), transparent)';
  }
]));
