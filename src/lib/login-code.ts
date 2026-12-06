export function getCodeFromFragment(hash: string) {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const code = params.get('code') ?? '';
  return /^[a-f\d]{32}$/i.test(code) ? code : '';
}
