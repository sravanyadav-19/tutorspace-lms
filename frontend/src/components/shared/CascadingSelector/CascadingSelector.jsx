import React, { useEffect, useState } from 'react'
import { BookOpen, ChevronDown, ArrowLeft, Layers } from 'lucide-react'
import styles from './CascadingSelector.module.css'

/**
 * Role-agnostic top-center cascading selector.
 * 1. Top-center Class dropdown; selecting a class minimizes the bar into a compact summary.
 * 2. Optional conditional second dropdown (e.g., Quiz) — appears ONLY after a class is selected
 *    and ONLY when secondaryItems.length > 1. Single-item lists are auto-selected and skipped.
 * 3. Renders main content (`children`) below once the required selection is complete.
 * 4. Renders a bottom "Go Back" button that reopens the class selector.
 */
const CascadingSelector = ({
  classes = [],
  selectedClass = null,
  onSelectClass,
  secondaryItems = null,
  selectedSecondary = null,
  onSelectSecondary = null,
  secondaryLabel = 'Quiz',
  getSecondaryName = (item) => item?.title || item?.name || 'Untitled',
  loadingSecondary = false,
  emptyClassMessage = 'No classes available yet.',
  children
}) => {
  const [isExpanded, setIsExpanded] = useState(!selectedClass)

  const hasSecondaryLevel = Array.isArray(secondaryItems) && typeof onSelectSecondary === 'function'
  const needsSecondaryPick =
    hasSecondaryLevel &&
    selectedClass &&
    !loadingSecondary &&
    secondaryItems.length > 1 &&
    !selectedSecondary

  // Auto-skip second dropdown if the selected class has exactly 1 secondary item
  useEffect(() => {
    if (
      hasSecondaryLevel &&
      selectedClass &&
      !loadingSecondary &&
      secondaryItems.length === 1 &&
      (!selectedSecondary || selectedSecondary.id !== secondaryItems[0].id)
    ) {
      onSelectSecondary(secondaryItems[0])
    }
  }, [hasSecondaryLevel, selectedClass, loadingSecondary, secondaryItems, selectedSecondary, onSelectSecondary])

  // Collapse bar automatically once final selection is complete
  useEffect(() => {
    if (!selectedClass) {
      setIsExpanded(true)
    } else if (!needsSecondaryPick) {
      setIsExpanded(false)
    }
  }, [selectedClass, needsSecondaryPick])

  const handleClassChange = (e) => {
    const id = Number(e.target.value)
    if (!id) {
      onSelectClass(null)
      if (onSelectSecondary) onSelectSecondary(null)
      setIsExpanded(true)
      return
    }
    const found = classes.find((c) => Number(c.id) === id) || null
    onSelectClass(found)
    if (onSelectSecondary) onSelectSecondary(null)
    if (!hasSecondaryLevel) {
      setIsExpanded(false)
    }
  }

  const handleSecondaryChange = (e) => {
    const id = Number(e.target.value)
    if (!id) {
      onSelectSecondary(null)
      return
    }
    const found = secondaryItems.find((item) => Number(item.id) === id) || null
    onSelectSecondary(found)
    setIsExpanded(false)
  }

  const handleGoBack = () => {
    if (onSelectSecondary) onSelectSecondary(null)
    onSelectClass(null)
    setIsExpanded(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const isSelectionComplete =
    Boolean(selectedClass) &&
    (!hasSecondaryLevel ||
      loadingSecondary ||
      secondaryItems.length <= 1 ||
      Boolean(selectedSecondary))

  return (
    <div className={styles.wrapper}>
      {/* Top-center selector bar */}
      <div className={styles.selectorDock}>
        {!isExpanded && selectedClass && !needsSecondaryPick ? (
          <div className={styles.compactBar}>
            <div className={styles.compactSummary}>
              <span className={styles.compactChip}>
                <BookOpen size={14} aria-hidden="true" />
                <span className={styles.compactText}>{selectedClass.name}</span>
                {selectedClass.subject && (
                  <span className={styles.compactSub}>· {selectedClass.subject}</span>
                )}
              </span>

              {hasSecondaryLevel && selectedSecondary && (
                <>
                  <span className={styles.crumbSep} aria-hidden="true">/</span>
                  <span className={styles.compactChip}>
                    <Layers size={14} aria-hidden="true" />
                    <span className={styles.compactText}>{getSecondaryName(selectedSecondary)}</span>
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              className={styles.changeBtn}
              onClick={() => setIsExpanded(true)}
            >
              Change
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className={styles.expandedBar}>
            {classes.length === 0 ? (
              <p className={styles.emptyNotice}>{emptyClassMessage}</p>
            ) : (
              <div className={styles.selectGroup}>
                <div className={styles.field}>
                  <label htmlFor="cascading-class-select" className={styles.fieldLabel}>
                    <BookOpen size={14} aria-hidden="true" />
                    <span>Class</span>
                  </label>
                  <select
                    id="cascading-class-select"
                    className={styles.select}
                    value={selectedClass?.id || ''}
                    onChange={handleClassChange}
                  >
                    <option value="">Select a class…</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}{cls.subject ? ` — ${cls.subject}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {hasSecondaryLevel && selectedClass && !loadingSecondary && secondaryItems.length > 1 && (
                  <div className={styles.field}>
                    <label htmlFor="cascading-secondary-select" className={styles.fieldLabel}>
                      <Layers size={14} aria-hidden="true" />
                      <span>{secondaryLabel}</span>
                    </label>
                    <select
                      id="cascading-secondary-select"
                      className={styles.select}
                      value={selectedSecondary?.id || ''}
                      onChange={handleSecondaryChange}
                    >
                      <option value="">Select a {secondaryLabel.toLowerCase()}…</option>
                      {secondaryItems.map((item) => (
                        <option key={item.id} value={item.id}>
                          {getSecondaryName(item)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main content area */}
      {isSelectionComplete && (
        <div className={styles.contentArea}>
          {children}

          {/* Bottom Go Back button */}
          <div className={styles.footerActions}>
            <button
              type="button"
              className={styles.goBackBtn}
              onClick={handleGoBack}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Go Back to Class Selection</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default CascadingSelector
