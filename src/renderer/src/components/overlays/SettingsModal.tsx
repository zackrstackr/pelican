import React, { useState } from 'react'

export default function SettingsModal() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)} className="px-2 py-1 text-xs rounded bg-gray-800 hover:bg-gray-700 border border-gray-700">
        Settings
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-gray-900 border border-gray-700 rounded p-4 min-w-[300px]">
            <div className="text-sm mb-3">Settings (stub)</div>
            <button onClick={() => setOpen(false)} className="px-2 py-1 text-xs rounded bg-gray-800 hover:bg-gray-700 border border-gray-700">Close</button>
          </div>
        </div>
      )}
    </>
  )
}

