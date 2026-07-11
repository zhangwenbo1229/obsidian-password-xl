export class PerformanceOptimizer {
	private static lastRenderTime = 0;

	static initialize(): void {
		this.lastRenderTime = 0;
	}

	static recordCardRenderTime(renderTime: number): void {
		this.lastRenderTime = renderTime;
	}

	static measureRenderTime<T>(operation: () => T, callback?: (duration: number) => void): T {
		const startedAt = performance.now();
		try {
			return operation();
		} finally {
			const duration = performance.now() - startedAt;
			this.recordCardRenderTime(duration);
			callback?.(duration);
		}
	}

	static measureSearchTime<T>(operation: () => T, callback?: (duration: number) => void): T {
		const startedAt = performance.now();
		try {
			return operation();
		} finally {
			callback?.(performance.now() - startedAt);
		}
	}

	static resizeDebounce(callback: () => void, delay = 250): () => void {
		let timer: number | null = null;
		return () => {
			if (timer !== null) window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				timer = null;
				callback();
			}, delay);
		};
	}

	static cleanup(): void {
		this.lastRenderTime = 0;
	}
}

export class MemoryLeakDetector {
	private static eventListeners = new Map<Element, Map<string, Set<EventListener>>>();

	static registerEventListener(element: Element, eventType: string, listener: EventListener): void {
		const eventMap = this.eventListeners.get(element) ?? new Map<string, Set<EventListener>>();
		const listeners = eventMap.get(eventType) ?? new Set<EventListener>();
		listeners.add(listener);
		eventMap.set(eventType, listeners);
		this.eventListeners.set(element, eventMap);
	}

	static clearEventListenersWithin(root: Element): void {
		for (const [element, eventMap] of this.eventListeners) {
			if (element !== root && !root.contains(element)) continue;
			for (const [eventType, listeners] of eventMap) {
				for (const listener of listeners) element.removeEventListener(eventType, listener);
			}
			this.eventListeners.delete(element);
		}
	}

	static cleanup(): void {
		for (const [element, eventMap] of this.eventListeners) {
			for (const [eventType, listeners] of eventMap) {
				for (const listener of listeners) element.removeEventListener(eventType, listener);
			}
		}
		this.eventListeners.clear();
	}
}
