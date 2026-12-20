import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { share, shareNote, whatsapp } from './share.ts'

// One tap to share, with a WhatsApp link for desktops that cannot open a share sheet.
export function ShareButton({
  text,
  label = 'Share',
  disabled,
}: {
  text: () => string
  label?: string
  disabled?: boolean
}) {
  const [note, setNote] = useState('')
  return (
    <span className="shareRow">
      <button
        type="button"
        className="btn"
        disabled={disabled}
        onClick={async () => setNote(shareNote[await share(text())])}
      >
        <Share2 /> {label}
      </button>
      <a
        className="linkish"
        href={whatsapp(disabled ? '' : text())}
        target="_blank"
        rel="noreferrer"
        aria-disabled={disabled}
      >
        WhatsApp
      </a>
      <span role="status" className="hint">
        {note}
      </span>
    </span>
  )
}
