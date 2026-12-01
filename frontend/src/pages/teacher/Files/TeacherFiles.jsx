import React, { useState, useEffect, useRef } from 'react'
import { ArrowLeft, FileText, Image, BookOpen, RefreshCw, Upload, Eye, Trash2, X, ZoomIn, Target, AlertCircle, Search } from 'lucide-react'
import DashboardLayout from '../../../components/layout/DashboardLayout'
import Button from '../../../components/shared/Button'
import ConfirmModal from '../../../components/shared/ConfirmModal'
import { classAPI, fileAPI } from '../../../services/api'
import styles from './TeacherFiles.module.css'
import { SkeletonGrid, SkeletonCard } from '../../../components/shared/Skeleton/Skeleton'
import EmptyState from '../../../components/shared/EmptyState'

const TeacherFiles = () => {
  const [classes, setClasses] = useState([])
  const [selectedClass, setSelectedClass] = useState(null)
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [filesLoading, setFilesLoading] = useState(false)
  const [description, setDescription] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewFile, setPreviewFile] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [zoomed, setZoomed] = useState(false)
  const [fileSearch, setFileSearch] = useState('')

  const fileInputRef = useRef(null)
  const token = localStorage.getItem('tutorspace_token')
  const [confirmModal, setConfirmModal] = useState({ open: false, fileId: null, fileName: '' })
  const [deleting, setDeleting] = useState(null)

  useEffect(() => { fetchClasses() }, [])
  useEffect(() => { if (selectedClass?.id) fetchFiles(selectedClass.id) }, [selectedClass])

  const fetchClasses = async () => {
    try {
      setLoading(true)
      const res = await classAPI.getTeacherClasses()
      const teacherClasses = res?.data?.data?.classes || []
      setClasses(teacherClasses)
      if (teacherClasses.length > 0) setSelectedClass(teacherClasses[0])
    } catch (err) {
      setError('Failed to load classes')
    } finally {
      setLoading(false)
    }
  }

  const fetchFiles = async (classId) => {
    try {
      setFilesLoading(true)
      const res = await fileAPI.getClassFiles(classId)
      setFiles(res?.data?.data?.files || [])
    } catch (err) {
      setFiles([])
    } finally {
      setFilesLoading(false)
    }
  }

  const isAllowedUploadFile = (file) => {
    if (!file) return false
    const allowedMimes = [
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg'
    ]
    const ext = (file.name || '').toLowerCase()
    return (
      allowedMimes.includes(file.type) ||
      ext.endsWith('.pdf') ||
      ext.endsWith('.ppt') ||
      ext.endsWith('.pptx') ||
      ext.endsWith('.png') ||
      ext.endsWith('.jpg') ||
      ext.endsWith('.jpeg')
    )
  }

  const handleFileSelect = (e) => {
    const file = e.target.files[0]
    if (file) {
      if (!isAllowedUploadFile(file)) {
        setError('Only PDF, PowerPoint (PPT/PPTX), PNG, and JPEG files are allowed')
        return
      }
      setSelectedFile(file)
      setError('')
    }
  }

  const handleDragOver = (e) => { e.preventDefault(); setDragOver(true) }
  const handleDragLeave = () => setDragOver(false)
  const handleDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) {
      if (!isAllowedUploadFile(file)) {
        setError('Only PDF, PowerPoint (PPT/PPTX), PNG, and JPEG files are allowed')
        return
      }
      setSelectedFile(file)
      setError('')
    }
  }

  const handleUpload = async () => {
    if (!selectedFile) { setError('Please select a file first'); return }
    if (!selectedClass?.id) { setError('Please select a class first'); return }
    setUploading(true); setError(''); setSuccess('')
    try {
      const formData = new FormData()
      formData.append('file', selectedFile)
      formData.append('description', description)
      const res = await fileAPI.uploadFile(selectedClass.id, formData)
      const uploadedFile = res?.data?.data?.file
      if (uploadedFile) {
        setFiles(prev => [uploadedFile, ...(prev || [])])
      }
      setSelectedFile(null)
      setDescription('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      setSuccess(`"${uploadedFile?.originalName || 'File'}" uploaded successfully!`)
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to upload file')
    } finally {
      setUploading(false)
    }
  }

  const promptDelete = (fileId, fileName) => setConfirmModal({ open: true, fileId, fileName })

  const handleDelete = async () => {
    const { fileId, fileName } = confirmModal
    if (!fileId) return
    setDeleting(fileId)
    try {
      await fileAPI.deleteFile(fileId)
      setFiles(prev => (prev || []).filter(f => f.id !== fileId))
      setSuccess(`"${fileName}" deleted successfully!`)
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError('Failed to delete file')
    } finally {
      setDeleting(null)
      setConfirmModal({ open: false, fileId: null, fileName: '' })
    }
  }

  const [previewUrl, setPreviewUrl] = useState('')

  useEffect(() => {
    if (!previewFile) {
      setPreviewUrl('')
      return undefined
    }
    let active = true
    let objectUrl = ''
    fileAPI.viewFile(previewFile.id)
      .then((res) => {
        if (!active) return
        objectUrl = URL.createObjectURL(res.data)
        setPreviewUrl(objectUrl)
      })
      .catch(() => {
        if (active) setPreviewUrl('')
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [previewFile])

  const handlePreview = (file) => { setPreviewFile(file); setZoomed(false) }
  const handleClosePreview = () => { setPreviewFile(null); setZoomed(false) }

  const getFileSize = (file) => {
    if (!file) return ''
    const bytes = file.size
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const formatDate = (dateString) => new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })

  const filteredFiles = (files || []).filter(file =>
    (file.description || file.originalName || '').toLowerCase().includes(fileSearch.toLowerCase().trim())
  )

  if (previewFile) {
    return (
      <div className={styles.fullPageViewer}>
        <div className={styles.viewerHeader}>
          <button className={styles.backBtn} onClick={handleClosePreview}>
            <ArrowLeft size={18} style={{ marginRight: '6px' }} /> Back to Files
          </button>
          <h1 className={styles.viewerTitle}>{previewFile.description || previewFile.originalName}</h1>
          <div className={styles.viewerRight}>
            <Target size={16} />
            <span>Teacher Preview</span>
          </div>
        </div>
        <div className={styles.viewerContent}>
          {previewFile.mimeType === 'application/pdf' && previewUrl && (
            <iframe
              src={`${previewUrl}#toolbar=1&navpanes=1&scrollbar=1`}
              className={styles.pdfFrame}
              title={previewFile.description || previewFile.originalName}
            />
          )}
          {(previewFile.mimeType === 'image/png' || previewFile.mimeType === 'image/jpeg') && previewUrl && (
            <div
              className={`${styles.imageContainer} ${zoomed ? styles.imageContainerZoomed : ''}`}
              onClick={() => setZoomed(!zoomed)}
            >
              <img
                src={previewUrl}
                alt={previewFile.description || previewFile.originalName}
                className={`${styles.viewerImage} ${zoomed ? styles.viewerImageZoomed : ''}`}
              />
              {!zoomed && <div className={styles.zoomHint}><ZoomIn size={14} /> Click to zoom in</div>}
              {zoomed && <div className={styles.zoomHint}><ZoomIn size={14} /> Click to zoom out</div>}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <DashboardLayout userRole="teacher">
      <div className={styles.filesPage}>
        {/* Page Header */}
        <div className={styles.pageHeader}>
          <div>
            <h1 className={styles.pageTitle}>
              <FileText size={22} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
              Class Materials & Files
            </h1>
            <p className={styles.pageSubtitle}>Upload and share PDF documents and PNG study guides with students</p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="secondary" onClick={fetchClasses}>
              <RefreshCw size={16} style={{ marginRight: '6px' }} /> Refresh
            </Button>
          </div>
        </div>

        {success && <div className={styles.successBanner}>{success}</div>}
        {error && <div className={styles.errorBanner} role="alert"><AlertCircle size={16} style={{ marginRight: '6px' }} /> {error}</div>}

        {loading ? <SkeletonCard /> : (classes || []).length === 0 ? (
          <EmptyState
            icon="classes"
            title="No Classes Assigned"
            message="You need to be assigned to a class before uploading files."
          />
        ) : (
          <div className={styles.contentLayout}>
            {/* Class Sidebar Selector */}
            <div className={styles.classSidebar}>
              <h3 className={styles.sidebarTitle}>Your Classes</h3>
              <div className={styles.classList}>
                {(classes || []).map(cls => (
                  <button
                    key={cls.id}
                    className={`${styles.classItem} ${selectedClass?.id === cls.id ? styles.classItemActive : ''}`}
                    onClick={() => setSelectedClass(cls)}
                  >
                    <BookOpen size={16} />
                    <div className={styles.classItemInfo}>
                      <p className={styles.classItemName}>{cls.name}</p>
                      <p className={styles.classItemSubject}>{cls.subject}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Main Upload & File Management Content */}
            <div className={styles.mainContent}>
              <div className={styles.uploadSection}>
                <h2 className={styles.sectionTitle}>
                  <Upload size={18} style={{ marginRight: '6px' }} />
                  Upload to {selectedClass?.name}
                </h2>
                <div className={styles.fileTypeNotice}>
                  <FileText size={14} color="#c64545" /> PDF <span>and</span> <Image size={14} color="#5db8a6" /> PNG <span>files allowed • Max 10MB</span>
                </div>

                <div
                  className={`${styles.dropZone} ${dragOver ? styles.dropZoneActive : ''} ${selectedFile ? styles.dropZoneHasFile : ''}`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className={styles.fileInput}
                    onChange={handleFileSelect}
                    accept=".pdf,.ppt,.pptx,.png,.jpg,.jpeg,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/png,image/jpeg"
                  />
                  {selectedFile ? (
                    <div className={styles.selectedFile}>
                      <div className={styles.selectedFileIcon}>
                        {selectedFile.type === 'application/pdf' ? <FileText size={28} color="#c64545" /> : <Image size={28} color="#5db8a6" />}
                      </div>
                      <div className={styles.selectedFileInfo}>
                        <p className={styles.selectedFileName}>{selectedFile.name}</p>
                        <p className={styles.selectedFileSize}>{getFileSize(selectedFile)} • {selectedFile.type === 'application/pdf' ? 'PDF Document' : selectedFile.type.startsWith('image/') ? 'Image' : 'PowerPoint Presentation'}</p>
                      </div>
                      <button
                        className={styles.removeFileBtn}
                        onClick={(e) => { e.stopPropagation(); setSelectedFile(null); if (fileInputRef.current) fileInputRef.current.value = '' }}
                        aria-label="Remove selected file"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className={styles.dropZoneContent}>
                      <div className={styles.dropZoneIcons}>
                        <FileText size={32} color="#c64545" />
                        <Image size={32} color="#5db8a6" />
                      </div>
                      <p className={styles.dropZoneText}>Drag & drop a PDF, PPT/PPTX, PNG, or JPEG file here, or <span className={styles.browseLink}>browse file</span></p>
                    </div>
                  )}
                </div>

                <div className={styles.descriptionField}>
                  <label className={styles.descriptionLabel}>File Title / Description</label>
                  <input
                    type="text"
                    className={styles.descriptionInput}
                    placeholder="e.g. Lecture 5 Slides, Homework 2 Study Guide..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleUpload}
                  loading={uploading}
                  disabled={uploading || !selectedFile}
                >
                  {uploading ? 'Uploading File...' : <><Upload size={16} style={{ marginRight: '6px' }} /> Upload File</>}
                </Button>
              </div>

              {/* Uploaded Files Section */}
              <div className={styles.filesSection}>
                <div className={styles.sectionHeader}>
                  <h2 className={styles.sectionTitle}>
                    Uploaded Files <span className={styles.fileCount}>{(files || []).length} files</span>
                  </h2>

                  {(files || []).length > 0 && (
                    <div className={styles.fileSearchBox}>
                      <Search size={16} className={styles.searchIcon} />
                      <input
                        type="text"
                        placeholder="Filter files..."
                        value={fileSearch}
                        onChange={(e) => setFileSearch(e.target.value)}
                        className={styles.fileSearchInput}
                      />
                    </div>
                  )}
                </div>

                {filesLoading ? <SkeletonGrid count={3} type="card" /> : filteredFiles.length === 0 ? (
                  <EmptyState
                    icon="files"
                    title={fileSearch ? 'No Files Found' : 'No Files Uploaded Yet'}
                    message={fileSearch ? 'Try a different search query' : `No study materials have been uploaded to ${selectedClass?.name} yet.`}
                    size="sm"
                  />
                ) : (
                  <div className={styles.filesList}>
                    {filteredFiles.map(file => (
                      <div key={file.id} className={styles.fileCard}>
                        <div className={styles.fileIcon}>
                          {file.mimeType === 'application/pdf' ? <FileText size={36} color="#c64545" /> : <Image size={36} color="#5db8a6" />}
                        </div>
                        <div className={styles.fileInfo}>
                          <p className={styles.fileName}>{file.description || file.originalName}</p>
                          <div className={styles.fileMeta}>
                            <span className={styles.formatBadge}>
                              {file.mimeType === 'application/pdf' ? 'PDF' : 'PNG'}
                            </span>
                            <span>•</span>
                            <span>{file.formattedSize}</span>
                            <span>•</span>
                            <span>{formatDate(file.uploadedAt)}</span>
                          </div>
                        </div>
                        <div className={styles.fileActions}>
                          <button
                            className={styles.previewBtn}
                            onClick={() => handlePreview(file)}
                          >
                            <Eye size={14} style={{ marginRight: '4px' }} /> Preview
                          </button>
                          <button
                            className={styles.deleteBtn}
                            onClick={() => promptDelete(file.id, file.originalName)}
                            title="Delete file"
                            aria-label="Delete file"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={confirmModal.open}
          onClose={() => setConfirmModal({ open: false, fileId: null, fileName: '' })}
          onConfirm={handleDelete}
          title="Delete File"
          message={`Delete "${confirmModal.fileName}"? Students will immediately lose access to this material.`}
          confirmLabel="Delete File"
          confirmVariant="danger"
          loading={!!deleting}
        />
      </div>
    </DashboardLayout>
  )
}

export default TeacherFiles