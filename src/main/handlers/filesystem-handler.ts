// src/main/handlers/filesystem-handler.ts - File system operations domain
import { BaseHandler } from './base-handler'
import { FileInfoSchema } from '../../shared/ipc-schemas'
import { z } from 'zod'
import { readFile, writeFile, mkdir, rm, rename, copyFile, stat, readdir } from 'fs/promises'
import { join, dirname } from 'path'
import { dialog } from 'electron'

export class FileSystemHandler extends BaseHandler {
  constructor() {
    super('fs')
  }

  register(): void {
    // Read file
    this.registerHandler(
      'read-file',
      z.string(),
      z.string(),
      async (filePath) => {
        console.log(`[FileSystem] Reading file: ${filePath}`)
        
        try {
          const content = await readFile(filePath, 'utf8')
          console.log(`[FileSystem] Successfully read ${content.length} characters`)
          return content
        } catch (error: any) {
          console.error(`[FileSystem] Failed to read file ${filePath}:`, error)
          throw new Error(`Failed to read file: ${error.message}`)
        }
      }
    )

    // Create file
    this.registerHandler(
      'create-file',
      z.tuple([z.string(), z.string()]),
      z.object({}),
      async ([filePath, content]) => {
        console.log(`[FileSystem] Creating file: ${filePath}`)
        
        try {
          // Ensure directory exists
          await mkdir(dirname(filePath), { recursive: true })
          await writeFile(filePath, content, 'utf8')
          console.log(`[FileSystem] Successfully created file`)
          return {}
        } catch (error: any) {
          console.error(`[FileSystem] Failed to create file ${filePath}:`, error)
          throw new Error(`Failed to create file: ${error.message}`)
        }
      }
    )

    // Create directory
    this.registerHandler(
      'create-directory',
      z.string(),
      z.object({}),
      async (dirPath) => {
        console.log(`[FileSystem] Creating directory: ${dirPath}`)
        
        try {
          await mkdir(dirPath, { recursive: true })
          console.log(`[FileSystem] Successfully created directory`)
          return {}
        } catch (error: any) {
          console.error(`[FileSystem] Failed to create directory ${dirPath}:`, error)
          throw new Error(`Failed to create directory: ${error.message}`)
        }
      }
    )

    // Delete file or directory
    this.registerHandler(
      'delete',
      z.string(),
      z.object({}),
      async (targetPath) => {
        console.log(`[FileSystem] Deleting: ${targetPath}`)
        
        try {
          await rm(targetPath, { recursive: true, force: true })
          console.log(`[FileSystem] Successfully deleted`)
          return {}
        } catch (error: any) {
          console.error(`[FileSystem] Failed to delete ${targetPath}:`, error)
          throw new Error(`Failed to delete: ${error.message}`)
        }
      }
    )

    // Rename/move file
    this.registerHandler(
      'rename',
      z.tuple([z.string(), z.string()]),
      z.object({}),
      async ([oldPath, newPath]) => {
        console.log(`[FileSystem] Renaming ${oldPath} to ${newPath}`)
        
        try {
          // Ensure destination directory exists
          await mkdir(dirname(newPath), { recursive: true })
          await rename(oldPath, newPath)
          console.log(`[FileSystem] Successfully renamed`)
          return {}
        } catch (error: any) {
          console.error(`[FileSystem] Failed to rename ${oldPath}:`, error)
          throw new Error(`Failed to rename: ${error.message}`)
        }
      }
    )

    // Copy file
    this.registerHandler(
      'copy',
      z.tuple([z.string(), z.string()]),
      z.object({}),
      async ([srcPath, destPath]) => {
        console.log(`[FileSystem] Copying ${srcPath} to ${destPath}`)
        
        try {
          // Ensure destination directory exists
          await mkdir(dirname(destPath), { recursive: true })
          await copyFile(srcPath, destPath)
          console.log(`[FileSystem] Successfully copied`)
          return {}
        } catch (error: any) {
          console.error(`[FileSystem] Failed to copy ${srcPath}:`, error)
          throw new Error(`Failed to copy: ${error.message}`)
        }
      }
    )

    // List directory
    this.registerHandler(
      'list-directory',
      z.string(),
      z.array(FileInfoSchema),
      async (dirPath) => {
        console.log(`[FileSystem] Listing directory: ${dirPath}`)
        
        try {
          const entries = await readdir(dirPath)
          const fileInfos = await Promise.all(
            entries.map(async (entry) => {
              const fullPath = join(dirPath, entry)
              const stats = await stat(fullPath)
              
              return {
                name: entry,
                path: fullPath,
                size: stats.size,
                isDirectory: stats.isDirectory(),
                lastModified: stats.mtime.getTime()
              }
            })
          )
          
          console.log(`[FileSystem] Found ${fileInfos.length} entries`)
          return fileInfos
        } catch (error: any) {
          console.error(`[FileSystem] Failed to list directory ${dirPath}:`, error)
          throw new Error(`Failed to list directory: ${error.message}`)
        }
      }
    )

    // Get file info
    this.registerHandler(
      'get-file-info',
      z.string(),
      FileInfoSchema,
      async (filePath) => {
        console.log(`[FileSystem] Getting info for: ${filePath}`)
        
        try {
          const stats = await stat(filePath)
          const fileInfo = {
            name: filePath.split('/').pop() || filePath,
            path: filePath,
            size: stats.size,
            isDirectory: stats.isDirectory(),
            lastModified: stats.mtime.getTime()
          }
          
          console.log(`[FileSystem] File info retrieved`)
          return fileInfo
        } catch (error: any) {
          console.error(`[FileSystem] Failed to get file info ${filePath}:`, error)
          throw new Error(`Failed to get file info: ${error.message}`)
        }
      }
    )

    // Open file dialog
    this.registerHandler(
      'open-file-dialog',
      z.any().optional(),
      z.array(z.string()),
      async (options = {}) => {
        console.log(`[FileSystem] Opening file dialog`)
        
        try {
          const result = await dialog.showOpenDialog({
            properties: ['openFile', 'multiSelections'],
            filters: [
              { name: 'All Files', extensions: ['*'] },
              { name: 'Text Files', extensions: ['txt', 'md', 'json'] },
              { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif'] }
            ],
            ...options
          })
          
          if (result.canceled) {
            return []
          }
          
          console.log(`[FileSystem] Selected ${result.filePaths.length} files`)
          return result.filePaths
        } catch (error: any) {
          console.error(`[FileSystem] File dialog failed:`, error)
          throw new Error(`File dialog failed: ${error.message}`)
        }
      }
    )

    // Save file dialog
    this.registerHandler(
      'save-file-dialog',
      z.tuple([z.string(), z.string()]),
      z.object({
        filePath: z.string()
      }),
      async ([filename, content]) => {
        console.log(`[FileSystem] Opening save dialog for: ${filename}`)
        
        try {
          const result = await dialog.showSaveDialog({
            defaultPath: filename,
            filters: [
              { name: 'All Files', extensions: ['*'] },
              { name: 'JSON Files', extensions: ['json'] },
              { name: 'Text Files', extensions: ['txt', 'md'] }
            ]
          })
          
          if (result.canceled || !result.filePath) {
            throw new Error('Save dialog was canceled')
          }
          
          // Write the file
          await writeFile(result.filePath, content, 'utf8')
          
          console.log(`[FileSystem] File saved to: ${result.filePath}`)
          return { filePath: result.filePath }
        } catch (error: any) {
          console.error(`[FileSystem] Save dialog failed:`, error)
          throw new Error(`Save dialog failed: ${error.message}`)
        }
      }
    )
  }
}
