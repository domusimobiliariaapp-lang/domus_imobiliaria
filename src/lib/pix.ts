/**
 * Gerador de PIX BR Code (EMV) conforme especificação BACEN.
 * Gera o código Copia e Cola (payload QR Code estático).
 */

function tlv(id: string, value: string): string {
  return `${id}${value.length.toString().padStart(2, '0')}${value}`
}

function crc16(payload: string): string {
  const data = payload + '6304'
  let crc = 0xffff
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function normalize(str: string, maxLen: number): string {
  return str
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .substring(0, maxLen)
    .toUpperCase()
}

export interface PixParams {
  key: string
  merchantName: string
  merchantCity: string
  amount?: number
  description?: string
}

export function generatePixCode(params: PixParams): string {
  const { key, merchantName, merchantCity, amount, description } = params

  const mai = tlv('00', 'BR.GOV.BCB.PIX')
    + tlv('01', key)
    + (description ? tlv('02', description.substring(0, 72)) : '')

  let payload =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('26', mai) +
    tlv('52', '0000') +
    tlv('53', '986')

  if (amount && amount > 0) {
    payload += tlv('54', amount.toFixed(2))
  }

  payload +=
    tlv('58', 'BR') +
    tlv('59', normalize(merchantName, 25)) +
    tlv('60', normalize(merchantCity, 15)) +
    tlv('62', tlv('05', '***'))

  return `${payload}6304${crc16(payload)}`
}

export function pixQrCodeUrl(pixCode: string, size = 200): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(pixCode)}`
}
