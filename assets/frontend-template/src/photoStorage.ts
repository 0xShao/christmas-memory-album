import { useEffect, useRef, useState } from 'react'
import { starAnchors } from './tree'

const defaultPhoto = `${import.meta.env.BASE_URL}photos/default.jpg`
const bundledPhotos = import.meta.glob<string>('./assets/photos/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
})
const photosBySlot = new Map(Object.entries(bundledPhotos).map(([path, url]) => [
  path.split('/').at(-1)?.split('.')[0],
  url,
]))

export const albumPhotos = starAnchors.map((_, index) =>
  photosBySlot.get(String(index + 1).padStart(2, '0')) ?? defaultPhoto,
)

type StoredPhoto = {
  index: number
  image: Blob
  name: string
}

type PhotoSource = { url: string; name: string }
const storeName = 'photos'

function openLibrary() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('starry-night-photo-library', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'index' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function readPhotos() {
  const library = await openLibrary()
  try {
    return await new Promise<StoredPhoto[]>((resolve, reject) => {
      const request = library.transaction(storeName).objectStore(storeName).getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    library.close()
  }
}

async function storePhoto(photo: StoredPhoto) {
  const library = await openLibrary()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = library.transaction(storeName, 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      transaction.objectStore(storeName).put(photo)
    })
  } finally {
    library.close()
  }
}

export function usePhotoLibrary() {
  const overrides = useRef(new Map<number, PhotoSource>())
  const [photos, setPhotos] = useState<Map<number, PhotoSource>>(() => new Map())

  useEffect(() => {
    let active = true
    const urls = overrides.current
    void readPhotos().then((records) => {
      if (!active) return
      for (const item of records) {
        if (item.index >= 0 && item.index < albumPhotos.length && !urls.has(item.index)) {
          urls.set(item.index, { url: URL.createObjectURL(item.image), name: item.name })
        }
      }
      setPhotos(new Map(urls))
    }).catch(() => undefined)

    return () => {
      active = false
      urls.forEach(({ url }) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  async function replacePhoto(index: number, file: File) {
    await storePhoto({ index, image: file, name: file.name })
    const urls = overrides.current
    const previous = urls.get(index)
    urls.set(index, { url: URL.createObjectURL(file), name: file.name })
    setPhotos(new Map(urls))
    if (previous) URL.revokeObjectURL(previous.url)
  }

  return { photos, replacePhoto }
}
