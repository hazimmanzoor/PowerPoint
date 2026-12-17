/** Opens a WhatsApp chat with the message ready to send. Ten-digit numbers are Indian. */
export function whatsappUrl(phone: string, message: string) {
  let digits = phone.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
export const emailUrl = (email: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
/** Long enough to be a real number, with or without a country code. */
export const isPhone = (phone?: string | null) => {
  const digits = (phone || '').replace(/\D/g, '').replace(/^0+/, '');
  return digits.length >= 8 && digits.length <= 15;
};
