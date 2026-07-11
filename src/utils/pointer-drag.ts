export type PointerDropPosition = 'before' | 'after' | 'on';

export interface PointerDragContext {
	source: HTMLElement;
	target: HTMLElement | null;
	clientX: number;
	clientY: number;
	position: PointerDropPosition;
}

export interface PointerDragOptions {
	container: HTMLElement;
	itemSelector: string;
	handleSelector: string;
	longPressMs?: number;
	canStart?: (source: HTMLElement) => boolean;
	getDropPosition?: (
		context: Omit<PointerDragContext, 'position' | 'target'> & { target: HTMLElement },
	) => PointerDropPosition;
	onDrop: (context: PointerDragContext) => void | Promise<void>;
}

interface PendingDrag {
	pointerId: number;
	handle: HTMLElement;
	source: HTMLElement;
	startX: number;
	startY: number;
	timer: number;
	handleDraggable: string | null;
	sourceDraggable: string | null;
}

export function setupPointerDrag(options: PointerDragOptions): () => void {
	const { container } = options;
	let pending: PendingDrag | null = null;
	let active = false;
	let ghost: HTMLElement | null = null;
	let target: HTMLElement | null = null;
	let position: PointerDropPosition = 'on';
	let latestX = 0;
	let latestY = 0;
	let autoScrollFrame: number | null = null;
	let suppressClicksUntil = 0;

	const clearTarget = () => {
		target?.removeClasses(['pointer-drop-before', 'pointer-drop-after', 'pointer-drop-on']);
		target = null;
	};

	const removeDocumentListeners = () => {
		document.removeEventListener('pointermove', handlePointerMove);
		document.removeEventListener('pointerup', handlePointerUp);
		document.removeEventListener('pointercancel', handlePointerCancel);
	};

	const cancelAutoScroll = () => {
		if (autoScrollFrame !== null) {
			window.cancelAnimationFrame(autoScrollFrame);
			autoScrollFrame = null;
		}
	};

	const finish = (shouldDrop: boolean) => {
		if (!pending) return;
		window.clearTimeout(pending.timer);
		const context: PointerDragContext = {
			source: pending.source,
			target,
			clientX: latestX,
			clientY: latestY,
			position,
		};
		if (active) suppressClicksUntil = Date.now() + 500;
		pending.source.removeClass('pointer-dragging');
		if (pending.handleDraggable === null) pending.handle.removeAttribute('draggable');
		else pending.handle.setAttribute('draggable', pending.handleDraggable);
		if (pending.sourceDraggable === null) pending.source.removeAttribute('draggable');
		else pending.source.setAttribute('draggable', pending.sourceDraggable);
		clearTarget();
		ghost?.remove();
		ghost = null;
		active = false;
		pending = null;
		cancelAutoScroll();
		removeDocumentListeners();
		document.body.removeClass('password-xl-pointer-drag-active');
		const pointElement = document.elementFromPoint(context.clientX, context.clientY);
		const droppedInsideContainer = Boolean(pointElement && container.contains(pointElement));
		if (
			shouldDrop &&
			context.target !== context.source &&
			(context.target !== null || droppedInsideContainer)
		) {
			void Promise.resolve(options.onDrop(context)).catch((error) => {
				console.error('Pointer drag drop failed:', error);
			});
		}
	};

	const getScrollableAncestor = (): HTMLElement | null => {
		let current: HTMLElement | null = container;
		while (current && current !== document.body) {
			const style = window.getComputedStyle(current);
			if (/(auto|scroll)/.test(style.overflowY) && current.scrollHeight > current.clientHeight) {
				return current;
			}
			current = current.parentElement;
		}
		return null;
	};

	const runAutoScroll = () => {
		if (!active) return;
		const scrollable = getScrollableAncestor();
		const rect = scrollable?.getBoundingClientRect() ?? {
			top: 0,
			bottom: window.innerHeight,
		};
		const edge = 52;
		let delta = 0;
		if (latestY < rect.top + edge) {
			delta = -Math.ceil((rect.top + edge - latestY) / 5);
		} else if (latestY > rect.bottom - edge) {
			delta = Math.ceil((latestY - (rect.bottom - edge)) / 5);
		}
		if (delta !== 0) {
			if (scrollable) scrollable.scrollTop += delta;
			else window.scrollBy(0, delta);
		}
		autoScrollFrame = window.requestAnimationFrame(runAutoScroll);
	};

	const resolveTarget = (clientX: number, clientY: number) => {
		const element = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
		const nextTarget = element?.closest<HTMLElement>(options.itemSelector) ?? null;
		const validTarget = nextTarget && container.contains(nextTarget) ? nextTarget : null;
		clearTarget();
		target = validTarget;
		if (!pending || !target || target === pending.source) return;
		position = options.getDropPosition?.({
			source: pending.source,
			target,
			clientX,
			clientY,
		}) ?? 'on';
		target.addClass(`pointer-drop-${position}`);
	};

	const activate = () => {
		if (!pending || options.canStart?.(pending.source) === false) {
			finish(false);
			return;
		}
		active = true;
		pending.source.addClass('pointer-dragging');
		document.body.addClass('password-xl-pointer-drag-active');
		const rect = pending.source.getBoundingClientRect();
		ghost = pending.source.cloneNode(true) as HTMLElement;
		ghost.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
		ghost.removeAttribute('draggable');
		ghost.addClass('pointer-drag-ghost');
		ghost.setAttribute('aria-hidden', 'true');
		ghost.style.width = `${rect.width}px`;
		document.body.appendChild(ghost);
		ghost.style.transform = `translate3d(${latestX + 12}px, ${latestY + 12}px, 0)`;
		resolveTarget(latestX, latestY);
		autoScrollFrame = window.requestAnimationFrame(runAutoScroll);
	};

	function handlePointerMove(event: PointerEvent) {
		if (!pending || event.pointerId !== pending.pointerId) return;
		latestX = event.clientX;
		latestY = event.clientY;
		if (!active) {
			const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
			if (distance > 12) finish(false);
			return;
		}
		event.preventDefault();
		ghost?.style.setProperty('transform', `translate3d(${event.clientX + 12}px, ${event.clientY + 12}px, 0)`);
		resolveTarget(event.clientX, event.clientY);
	}

	function handlePointerUp(event: PointerEvent) {
		if (!pending || event.pointerId !== pending.pointerId) return;
		if (active) {
			event.preventDefault();
			resolveTarget(event.clientX, event.clientY);
		}
		finish(active);
	}

	function handlePointerCancel(event: PointerEvent) {
		if (pending && event.pointerId === pending.pointerId) finish(false);
	}

	const handlePointerDown = (event: PointerEvent) => {
		if (event.pointerType === 'mouse' || !event.isPrimary || pending) return;
		const eventTarget = event.target as HTMLElement;
		const handle = eventTarget.closest<HTMLElement>(options.handleSelector);
		const source = handle?.closest<HTMLElement>(options.itemSelector);
		if (!handle || !source || !container.contains(source)) return;
		latestX = event.clientX;
		latestY = event.clientY;
		const handleDraggable = handle.getAttribute('draggable');
		const sourceDraggable = source.getAttribute('draggable');
		handle.setAttribute('draggable', 'false');
		source.setAttribute('draggable', 'false');
		const timer = window.setTimeout(activate, options.longPressMs ?? 220);
		pending = {
			pointerId: event.pointerId,
			handle,
			source,
			startX: event.clientX,
			startY: event.clientY,
			timer,
			handleDraggable,
			sourceDraggable,
		};
		document.addEventListener('pointermove', handlePointerMove, { passive: false });
		document.addEventListener('pointerup', handlePointerUp, { passive: false });
		document.addEventListener('pointercancel', handlePointerCancel);
	};

	const suppressPostDragClick = (event: MouseEvent) => {
		if (Date.now() < suppressClicksUntil) {
			event.preventDefault();
			event.stopPropagation();
		}
	};

	container.addEventListener('pointerdown', handlePointerDown);
	container.addEventListener('click', suppressPostDragClick, true);
	return () => {
		finish(false);
		container.removeEventListener('pointerdown', handlePointerDown);
		container.removeEventListener('click', suppressPostDragClick, true);
	};
}
