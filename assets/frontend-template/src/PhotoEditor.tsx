import { useEffect, useRef, useState } from 'react'
import { albumPhotos } from './photoStorage'

type Props = {
  initialIndex: number
  photoAt: (index: number) => string
  photoName: (index: number) => string | undefined
  onReplace: (index: number, file: File) => Promise<void>
  onClose: () => void
}

async function isReadable(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return true
  } catch {
    return false
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function PhotoEditor({ initialIndex, photoAt, photoName, onReplace, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [index, setIndex] = useState(initialIndex)
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  function clearFile() {
    setFile(null)
    if (picker.current) picker.current.value = ''
  }

  async function save() {
    if (!file || saving) return
    setSaving(true)
    setMessage('')
    try {
      if (!await isReadable(file)) {
        setMessage('无法读取这张图片，请换一张 JPG、PNG 或 WebP。')
        return
      }
      await onReplace(index, file)
      clearFile()
      setMessage(`已替换第 ${index + 1} 颗星的照片。`)
    } catch {
      setMessage('未能保存照片，请检查浏览器存储后再试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="photo-dialog photo-editor"
      aria-labelledby="editor-title"
      onClose={onClose}
      onCancel={(event) => { if (saving) event.preventDefault() }}
      onClick={(event) => {
        if (!saving && event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <form className="photo-card editor-form" onSubmit={(event) => { event.preventDefault(); void save() }}>
        <div className="photo-card__heading">
          <h2 id="editor-title">替换星星照片</h2>
          <button className="close-button" type="button" aria-label="关闭替换面板" disabled={saving} onClick={() => dialog.current?.close()}>×</button>
        </div>
        <label className="editor-field">
          选择星星
          <select
            disabled={saving}
            value={index}
            onChange={(event) => {
              setIndex(Number(event.currentTarget.value))
              clearFile()
              setMessage('')
            }}
          >
            {albumPhotos.map((_, slot) => (
              <option key={slot} value={slot}>第 {String(slot + 1).padStart(2, '0')} 颗星{slot === 0 ? '（树顶）' : ''}</option>
            ))}
          </select>
        </label>
        <div className="editor-preview">
          <img src={photoAt(index)} alt="当前照片预览" />
          <div><strong>当前照片</strong><small>{photoName(index) ?? '内置相册照片'}</small></div>
        </div>
        <label className="editor-field">
          选择新照片
          <input
            ref={picker}
            type="file"
            accept="image/*"
            disabled={saving}
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0] ?? null)
              setMessage('')
            }}
          />
        </label>
        <p className="editor-note">照片仅保存在当前浏览器。</p>
        {message && <p className="editor-note editor-status" role="status">{message}</p>}
        <button className="return-button editor-save" type="submit" disabled={!file || saving}>{saving ? '保存中…' : '保存替换'}</button>
      </form>
    </dialog>
  )
}
