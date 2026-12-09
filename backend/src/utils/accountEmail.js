const localAdminPattern = /^[a-z0-9][a-z0-9._-]*@edumind\.test$/;
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function isLocalAdminEmail(address) {
  return localAdminPattern.test(address);
}

export function normalizeAccountEmail(value, { allowLocalAdmin = false } = {}) {
  if (typeof value !== 'string') return null;
  const address = value.trim().toLowerCase();
  if (address.length > 150) return null;
  if (address.endsWith('@edumind.test')) {
    return allowLocalAdmin && isLocalAdminEmail(address) ? address : null;
  }
  return emailPattern.test(address) ? address : null;
}
