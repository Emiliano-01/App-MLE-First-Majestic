import React, { useState, useRef, useEffect } from 'react';

interface SwipeRowProps {
  children: React.ReactNode;
  actions: React.ReactNode;
  actionWidth?: number;
  className?: string;
}

/**
 * SwipeRow Component inspirado en React Bits (https://reactbits.dev/micro/swipe-row)
 * Permite deslizar la fila hacia la izquierda y SE MANTIENE ABIERTA para seleccionar
 * tranquilamente cualquiera de las opciones (Ver QR, Detalle o Cancelar).
 * Soporta ratón en escritorio y gestos táctiles en móvil.
 */
export const SwipeRow: React.FC<SwipeRowProps> = ({
  children,
  actions,
  actionWidth = 140,
  className = ''
}) => {
  const [offsetX, setOffsetX] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef<number>(0);
  const startYRef = useRef<number>(0);
  const initialOffsetRef = useRef<number>(0);
  const hasMovedRef = useRef<boolean>(false);
  const isVerticalScrollRef = useRef<boolean>(false);
  const pointerIdRef = useRef<number | null>(null);

  // Cerrar únicamente cuando se hace clic FUERA del componente
  useEffect(() => {
    const handleDocumentMouseDown = (e: MouseEvent) => {
      if (isOpen && !isDragging) {
        if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
          setIsOpen(false);
          setOffsetX(0);
        }
      }
    };

    window.addEventListener('mousedown', handleDocumentMouseDown);
    return () => window.removeEventListener('mousedown', handleDocumentMouseDown);
  }, [isOpen, isDragging]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Si se hizo clic en un botón interactivo dentro de la fila, no interferir con su evento
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select')) {
      return;
    }

    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    initialOffsetRef.current = isOpen ? -actionWidth : 0;
    hasMovedRef.current = false;
    isVerticalScrollRef.current = false;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;

    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    // Detectar scroll vertical intencional en móviles
    if (!hasMovedRef.current) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 6) {
        isVerticalScrollRef.current = true;
        setIsDragging(false);
        try {
          if (pointerIdRef.current !== null && e.currentTarget.hasPointerCapture(pointerIdRef.current)) {
            e.currentTarget.releasePointerCapture(pointerIdRef.current);
          }
        } catch {}
        return;
      }
      if (Math.abs(dx) > 6) {
        hasMovedRef.current = true;
      }
    }

    if (isVerticalScrollRef.current || !hasMovedRef.current) return;

    let targetOffset = initialOffsetRef.current + dx;

    // Resistencia elástica hacia la derecha o más allá del ancho de acción
    if (targetOffset > 0) {
      targetOffset = Math.min(targetOffset * 0.15, 20);
    } else if (targetOffset < -actionWidth) {
      const over = Math.abs(targetOffset) - actionWidth;
      targetOffset = -actionWidth - over * 0.25;
    }

    setOffsetX(targetOffset);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

    try {
      if (pointerIdRef.current !== null && e.currentTarget.hasPointerCapture(pointerIdRef.current)) {
        e.currentTarget.releasePointerCapture(pointerIdRef.current);
      }
    } catch {}

    pointerIdRef.current = null;

    // Si fue solo un clic en el cuerpo de la fila sin arrastrar
    if (!hasMovedRef.current) {
      if (isOpen) {
        // Clic en la fila abierta -> cierra suavemente
        setIsOpen(false);
        setOffsetX(0);
      }
      return;
    }

    // Umbral de apertura: al arrastrar más de 35px hacia la izquierda, se abre y SE MANTIENE ABIERTO
    if (offsetX < -35) {
      setIsOpen(true);
      setOffsetX(-actionWidth);
    } else {
      setIsOpen(false);
      setOffsetX(0);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    try {
      if (pointerIdRef.current !== null && e.currentTarget.hasPointerCapture(pointerIdRef.current)) {
        e.currentTarget.releasePointerCapture(pointerIdRef.current);
      }
    } catch {}
    setOffsetX(isOpen ? -actionWidth : 0);
  };

  return (
    <div className={`swipe-row-container ${className}`} ref={containerRef}>
      {/* Fondo con acciones contextuales que se revelan al deslizar a la izquierda */}
      <div
        className="swipe-row-actions-tray"
        style={{
          width: `${actionWidth}px`,
          visibility: (isOpen || isDragging || offsetX < -2) ? 'visible' : 'hidden',
          pointerEvents: isOpen ? 'auto' : 'none'
        }}
      >
        {actions}
      </div>

      {/* Contenido frontal deslizable */}
      <div
        className={`swipe-row-foreground ${isDragging ? 'is-dragging' : ''} ${isOpen ? 'is-open' : ''}`}
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: isDragging ? 'none' : 'transform 0.28s cubic-bezier(0.25, 1, 0.5, 1)',
          width: '100%',
          minWidth: '100%'
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <div className="swipe-row-body">
          {children}
        </div>
      </div>
    </div>
  );
};
