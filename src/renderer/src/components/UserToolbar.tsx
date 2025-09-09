// UserToolbar.tsx - Using EXISTING user components
import React from 'react'

// Import the ACTUAL existing components
import ShareExportMenu from '@/components/overlays/ShareExportMenu'
import SettingsModal from '@/components/overlays/SettingsModal'
import InternetToggle from '@/components/overlays/InternetToggle'
import ThemeToggle from '@/components/overlays/ThemeToggle'
// Context selection moved near chat input; omit here to reduce duplication

export default function UserToolbar() {
  return (
    <div className="flex items-center gap-2 w-full">
      {/* Left-aligned controls */}
      <InternetToggle />
      <ThemeToggle />
      <SettingsModal />
      {/* Spacer pushes share to the far right */}
      <div className="flex-1" />
      {/* Right-aligned Share/Export button */}
      <ShareExportMenu />
    </div>
  )
}
