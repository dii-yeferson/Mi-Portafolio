import localFont from 'next/font/local'

import '../globals.css'

const geist = localFont({
  src: '../../fonts/geist.woff2',
  weight: '100 900',
  variable: '--font-geist',
  display: 'swap',
  adjustFontFallback: false,
})

const instrumentSerif = localFont({
  src: [
    { path: '../../fonts/instrument-serif-regular.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/instrument-serif-italic.woff2', weight: '400', style: 'italic' },
  ],
  variable: '--font-instrument-serif',
  display: 'swap',
  adjustFontFallback: false,
})

const jetbrainsMono = localFont({
  src: '../../fonts/jetbrains-mono.woff2',
  weight: '100 800',
  variable: '--font-jetbrains-mono',
  display: 'swap',
  adjustFontFallback: false,
})

export default function AdminLayout({ children }: LayoutProps<'/administrador'>) {
  return (
    <html
      lang="es"
      data-theme="dark"
      className={`${geist.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <body>{children}</body>
    </html>
  )
}
