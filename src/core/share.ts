export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function showToast(message: string): void {
  const existing = document.querySelector('.arcade-toast');
  if (existing) existing.remove();

  const el = document.createElement('div');
  el.className = 'arcade-toast';
  el.textContent = message;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('visible'));
  window.setTimeout(() => {
    el.classList.remove('visible');
    window.setTimeout(() => el.remove(), 250);
  }, 2200);
}
