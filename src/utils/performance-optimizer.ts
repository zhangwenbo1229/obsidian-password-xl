export interface PerformanceMetrics {
	startupTime: number;
	cardRenderTime: number;
	searchResponseTime: number;
	memoryUsage: number;
	domNodeCount: number;
	eventListenerCount: number;
	timestamp: number;
}

export interface DebounceOptions {
	leading?: boolean;
	trailing?: boolean;
	maxWait?: number;
}

export interface ThrottleOptions {
	leading?: boolean;
	trailing?: boolean;
}

export class PerformanceOptimizer {
	private static metrics: PerformanceMetrics[] = [];
	private static startupStartTime: number = 0;
	private static resizeDebounceTimer: number | null = null;
	private static scrollThrottleTimer: number | null = null;
	private static lastScrollTime: number = 0;

	static initialize() {
		this.startupStartTime = performance.now();
		this.startPerformanceMonitoring();
	}

	static recordStartupTime() {
		const startupTime = performance.now() - this.startupStartTime;
		this.recordMetric({
			startupTime,
			cardRenderTime: 0,
			searchResponseTime: 0,
			memoryUsage: this.getMemoryUsage(),
			domNodeCount: this.getDOMNodeCount(),
			eventListenerCount: this.getEventListenerCount(),
			timestamp: Date.now()
		});
		return startupTime;
	}

	static recordCardRenderTime(renderTime: number) {
		const lastMetric = this.metrics[this.metrics.length - 1];
		if (lastMetric) {
			lastMetric.cardRenderTime = renderTime;
		}
	}

	static recordSearchResponseTime(searchTime: number) {
		const lastMetric = this.metrics[this.metrics.length - 1];
		if (lastMetric) {
			lastMetric.searchResponseTime = searchTime;
		}
	}

	static recordMetric(metric: PerformanceMetrics) {
		this.metrics.push(metric);
		this.keepOnlyRecentMetrics();
	}

	static getMetrics(): PerformanceMetrics[] {
		return [...this.metrics];
	}

	static getAverageMetrics(): Partial<PerformanceMetrics> {
		if (this.metrics.length === 0) return {};

		const sum = this.metrics.reduce((acc, metric) => ({
			startupTime: acc.startupTime + metric.startupTime,
			cardRenderTime: acc.cardRenderTime + metric.cardRenderTime,
			searchResponseTime: acc.searchResponseTime + metric.searchResponseTime,
			memoryUsage: acc.memoryUsage + metric.memoryUsage,
			domNodeCount: acc.domNodeCount + metric.domNodeCount,
			eventListenerCount: acc.eventListenerCount + metric.eventListenerCount
		}), {
			startupTime: 0,
			cardRenderTime: 0,
			searchResponseTime: 0,
			memoryUsage: 0,
			domNodeCount: 0,
			eventListenerCount: 0
		});

		const count = this.metrics.length;
		return {
			startupTime: sum.startupTime / count,
			cardRenderTime: sum.cardRenderTime / count,
			searchResponseTime: sum.searchResponseTime / count,
			memoryUsage: sum.memoryUsage / count,
			domNodeCount: sum.domNodeCount / count,
			eventListenerCount: sum.eventListenerCount / count
		};
	}

	static clearMetrics() {
		this.metrics = [];
	}

	private static keepOnlyRecentMetrics() {
		const maxMetrics = 100;
		if (this.metrics.length > maxMetrics) {
			this.metrics = this.metrics.slice(-maxMetrics);
		}
	}

	static debounce<T extends (...args: any[]) => any>(
		func: T,
		wait: number,
		options: DebounceOptions = {}
	): (...args: Parameters<T>) => void {
		let timeoutId: number | null = null;
		let lastArgs: Parameters<T> | null = null;
		let lastThis: any = null;
		let maxWaitTimeoutId: number | null = null;
		let result: ReturnType<T>;

		const { leading = false, trailing = true, maxWait } = options;

		const invokeFunc = (time: number) => {
			const args = lastArgs!;
			const thisArg = lastThis;
			lastArgs = null;
			lastThis = null;
			timeoutId = null;
			maxWaitTimeoutId = null;
			result = func.apply(thisArg, args);
			return result;
		};

		const startTimer = (pendingFunc: () => void, waitTime: number) => {
			return window.setTimeout(pendingFunc, waitTime);
		};

		const cancelTimer = (timerId: number | null) => {
			if (timerId !== null) {
				window.clearTimeout(timerId);
			}
		};

		const remainingWait = (waitTime: number) => {
			if (timeoutId === null) return waitTime;
			const elapsed = performance.now() - (timeoutId as any);
			return Math.max(0, waitTime - elapsed);
		};

		const shouldInvoke = (time: number) => {
			const timeSinceLastCall = time - (this as any).lastCallTime;
			const timeSinceLastInvoke = time - (this as any).lastInvokeTime;
			return (
				timeoutId === null ||
				timeSinceLastCall >= wait ||
				timeSinceLastInvoke < 0 ||
				(time - (this as any).lastInvokeTime) >= (maxWait || 0)
			);
		};

		const trailingEdge = (time: number) => {
			timeoutId = null;
			if (trailing && lastArgs) {
				return invokeFunc(time);
			}
			lastArgs = null;
			lastThis = null;
			return result;
		};

		const leadingEdge = (time: number) => {
			lastArgs = lastArgs;
			lastThis = lastThis;
			(this as any).lastCallTime = time;
			if (leading && timeoutId === null) {
				return invokeFunc(time);
			}
			return result;
		};

		return function(this: any, ...args: Parameters<T>) {
			const time = performance.now();
			const shouldInvokeNow = shouldInvoke(time);

			lastArgs = args;
			lastThis = this;

			if (shouldInvokeNow) {
				if (timeoutId === null) {
					return leadingEdge(time);
				}
				if (maxWait) {
					cancelTimer(maxWaitTimeoutId!);
					maxWaitTimeoutId = startTimer(() => invokeFunc(time), maxWait);
				}
			}

			if (timeoutId === null) {
				timeoutId = startTimer(() => trailingEdge(time), wait);
			}

			cancelTimer(timeoutId!);
			timeoutId = startTimer(() => trailingEdge(time), remainingWait(wait));

			return result;
		};
	}

	static throttle<T extends (...args: any[]) => any>(
		func: T,
		wait: number,
		options: ThrottleOptions = {}
	): (...args: Parameters<T>) => void {
		let timeoutId: number | null = null;
		let previous = 0;
		let result: ReturnType<T>;
		const { leading = true, trailing = true } = options;

		const invokeFunc = (time: number, args: Parameters<T>, thisArg: any) => {
			previous = time;
			timeoutId = null;
			result = func.apply(thisArg, args);
			return result;
		};

		const remainingWait = (time: number) => {
			const remaining = wait - (time - previous);
			return remaining <= 0 ? 0 : remaining;
		};

		return function(this: any, ...args: Parameters<T>) {
			const time = performance.now();
			const shouldInvoke = remainingWait(time) <= 0;

			if (shouldInvoke) {
				if (timeoutId !== null) {
					window.clearTimeout(timeoutId);
					timeoutId = null;
				}
				previous = time;
				result = func.apply(this, args);
			} else if (timeoutId === null && trailing) {
				timeoutId = window.setTimeout(() => {
					previous = leading === false ? 0 : performance.now();
					timeoutId = null;
					result = func.apply(this, args);
				}, remainingWait(time));
			}

			return result;
		};
	}

	static resizeDebounce = (callback: () => void, delay: number = 250) => {
		return this.debounce(callback, delay, { leading: false, trailing: true });
	};

	static scrollThrottle = (callback: () => void, limit: number = 100) => {
		return this.throttle(callback, limit, { leading: true, trailing: true });
	};

	static searchDebounce = (callback: (query: string) => void, delay: number = 300) => {
		return this.debounce(callback, delay, { leading: false, trailing: true });
	};

	static measureRenderTime<T>(func: () => T, callback?: (time: number) => void): T {
		const startTime = performance.now();
		try {
			return func();
		} finally {
			const endTime = performance.now();
			const renderTime = endTime - startTime;
			this.recordCardRenderTime(renderTime);
			callback?.(renderTime);
		}
	}

	static measureSearchTime<T>(func: () => T, callback?: (time: number) => void): T {
		const startTime = performance.now();
		try {
			return func();
		} finally {
			const endTime = performance.now();
			const searchTime = endTime - startTime;
			this.recordSearchResponseTime(searchTime);
			callback?.(searchTime);
		}
	}

	static batchDOMUpdates(updates: (() => void)[]) {
		return this.measureRenderTime(() => {
			document.body.classList.add('batch-update');
			try {
				updates.forEach(update => update());
			} finally {
				document.body.classList.remove('batch-update');
			}
		});
	}

	static requestAnimationFrameWithTimeout(
		callback: () => void,
		timeout: number = 1000
	): Promise<void> {
		return new Promise((resolve, reject) => {
			const rafId = requestAnimationFrame(() => {
				try {
					callback();
					resolve();
				} catch (error) {
					reject(error);
				}
			});

			setTimeout(() => {
				cancelAnimationFrame(rafId);
				reject(new Error('requestAnimationFrame timeout'));
			}, timeout);
		});
	}

	static idleCallback(
		callback: () => void,
		timeout?: number
	): void {
		if ('requestIdleCallback' in window) {
			window.requestIdleCallback(() => callback(), { timeout });
		} else {
			setTimeout(callback, 0);
		}
	}

	static async lazyLoad<T>(
		loadFn: () => Promise<T>,
		placeholder?: T
	): Promise<T> {
		try {
			const result = await loadFn();
			return result;
		} catch (error) {
			console.warn('Lazy load failed, using placeholder:', error);
			return placeholder as T;
		}
	}

	static createLazyRenderer<T>(
		items: T[],
		renderFn: (item: T, index: number) => void,
		batchSize: number = 10,
		batchDelay: number = 16
	) {
		let currentIndex = 0;
		let isCancelled = false;

		const renderBatch = async () => {
			if (isCancelled) return;

			const batch = items.slice(currentIndex, currentIndex + batchSize);
			batch.forEach((item, index) => {
				renderFn(item, currentIndex + index);
			});

			currentIndex += batchSize;

			if (currentIndex < items.length) {
				await new Promise(resolve => setTimeout(resolve, batchDelay));
				return this.idleCallback(() => renderBatch());
			}
		};

		const cancel = () => {
			isCancelled = true;
		};

		const start = () => {
			currentIndex = 0;
			isCancelled = false;
			renderBatch();
		};

		return { start, cancel };
	}

	static getMemoryUsage(): number {
		if ('memory' in performance && (performance as any).memory) {
			return (performance as any).memory.usedJSHeapSize / 1048576;
		}
		return 0;
	}

	static getDOMNodeCount(): number {
		return document.querySelectorAll('*').length;
	}

	static getEventListenerCount(): number {
		let count = 0;
		const getAllElements = (element: Element) => {
			const elements = element.children;
			for (let i = 0; i < elements.length; i++) {
				count++;
				const childElement = elements[i] as Element | undefined;
				if (childElement) {
					getAllElements(childElement);
				}
			}
		};
		getAllElements(document.body);
		return count;
	}

	static generatePerformanceReport(): string {
		const avgMetrics = this.getAverageMetrics();
		const latestMetrics = this.metrics[this.metrics.length - 1];

		return `
Performance Report
==================
Startup Time: ${latestMetrics?.startupTime.toFixed(2)}ms
Card Render Time: ${latestMetrics?.cardRenderTime.toFixed(2)}ms
Search Response Time: ${latestMetrics?.searchResponseTime.toFixed(2)}ms
Memory Usage: ${latestMetrics?.memoryUsage.toFixed(2)}MB
DOM Node Count: ${latestMetrics?.domNodeCount}
Event Listener Count: ${latestMetrics?.eventListenerCount}

Average Metrics (Last ${this.metrics.length} measurements)
--------------------
Startup Time: ${avgMetrics.startupTime?.toFixed(2)}ms
Card Render Time: ${avgMetrics.cardRenderTime?.toFixed(2)}ms
Search Response Time: ${avgMetrics.searchResponseTime?.toFixed(2)}ms
Memory Usage: ${avgMetrics.memoryUsage?.toFixed(2)}MB
DOM Node Count: ${avgMetrics.domNodeCount?.toFixed(0)}
Event Listener Count: ${avgMetrics.eventListenerCount?.toFixed(0)}
		`.trim();
	}

	static startPerformanceMonitoring() {
		setInterval(() => {
			this.recordMetric({
				startupTime: 0,
				cardRenderTime: 0,
				searchResponseTime: 0,
				memoryUsage: this.getMemoryUsage(),
				domNodeCount: this.getDOMNodeCount(),
				eventListenerCount: this.getEventListenerCount(),
				timestamp: Date.now()
			});
		}, 30000);
	}

	static cleanup() {
		if (this.resizeDebounceTimer !== null) {
			clearTimeout(this.resizeDebounceTimer);
			this.resizeDebounceTimer = null;
		}
		if (this.scrollThrottleTimer !== null) {
			clearTimeout(this.scrollThrottleTimer);
			this.scrollThrottleTimer = null;
		}
		this.clearMetrics();
	}
}

export class VirtualScrollManager<T> {
	private items: T[] = [];
	private visibleItems: Set<number> = new Set();
	private itemHeight: number;
	private containerHeight: number;
	private scrollTop: number = 0;
	private renderFunction: (item: T, index: number) => HTMLElement;
	private containerElement: HTMLElement | null = null;
	private bufferZone: number = 3;

	constructor(
		itemHeight: number,
		containerHeight: number,
		renderFunction: (item: T, index: number) => HTMLElement
	) {
		this.itemHeight = itemHeight;
		this.containerHeight = containerHeight;
		this.renderFunction = renderFunction;
	}

	setItems(items: T[]) {
		this.items = items;
		this.updateVisibleItems();
	}

	setItemHeight(height: number) {
		this.itemHeight = height;
		this.updateVisibleItems();
	}

	setContainerHeight(height: number) {
		this.containerHeight = height;
		this.updateVisibleItems();
	}

	setContainer(element: HTMLElement) {
		this.containerElement = element;
		this.setupScrollListener();
	}

	private setupScrollListener() {
		if (!this.containerElement) return;

		const handleScroll = PerformanceOptimizer.throttle(() => {
			this.scrollTop = this.containerElement!.scrollTop;
			this.updateVisibleItems();
		}, 16);

		this.containerElement.addEventListener('scroll', handleScroll);
	}

	private getVisibleRange(): { start: number; end: number } {
		const startIndex = Math.max(0, Math.floor(this.scrollTop / this.itemHeight) - this.bufferZone);
		const visibleCount = Math.ceil(this.containerHeight / this.itemHeight);
		const endIndex = Math.min(
			this.items.length,
			startIndex + visibleCount + this.bufferZone * 2
		);
		return { start: startIndex, end: endIndex };
	}

	private updateVisibleItems() {
		const { start, end } = this.getVisibleRange();
		const newVisibleItems = new Set<number>();

		for (let i = start; i < end; i++) {
			newVisibleItems.add(i);
		}

		const addedItems = new Set<number>();
		const removedItems = new Set<number>();

		newVisibleItems.forEach(index => {
			if (!this.visibleItems.has(index)) {
				addedItems.add(index);
			}
		});

		this.visibleItems.forEach(index => {
			if (!newVisibleItems.has(index)) {
				removedItems.add(index);
			}
		});

		this.visibleItems = newVisibleItems;

		this.renderAddedItems(addedItems);
		this.removeRemovedItems(removedItems);
	}

	private renderAddedItems(indices: Set<number>) {
		if (!this.containerElement) return;

		indices.forEach(index => {
			if (index >= 0 && index < this.items.length) {
				const item = this.items[index];
				if (item) {
					const element = this.renderFunction(item, index);
					element.style.position = 'absolute';
					element.style.top = `${index * this.itemHeight}px`;
					element.style.height = `${this.itemHeight}px`;
					element.dataset.index = index.toString();
					this.containerElement!.appendChild(element);
				}
			}
		});
	}

	removeRemovedItems(indices: Set<number>) {
		if (!this.containerElement) return;

		indices.forEach(index => {
			const element = this.containerElement!.querySelector(`[data-index="${index}"]`) as HTMLElement;
			if (element) {
				element.remove();
			}
		});
	}

	render() {
		if (!this.containerElement) return;

		this.containerElement.style.position = 'relative';
		this.containerElement.style.height = `${this.containerHeight}px`;
		this.containerElement.style.overflow = 'auto';

		const totalHeight = this.items.length * this.itemHeight;
		this.containerElement.style.minHeight = `${totalHeight}px`;

		this.updateVisibleItems();
	}

	cleanup() {
		if (this.containerElement) {
			this.containerElement.innerHTML = '';
		}
		this.visibleItems.clear();
	}

	getVisibleItems(): T[] {
		const result: T[] = [];
		Array.from(this.visibleItems)
			.sort((a, b) => a - b)
			.forEach(index => {
				const item = this.items[index];
				if (item) {
					result.push(item);
				}
			});
		return result;
	}

	getTotalHeight(): number {
		return this.items.length * this.itemHeight;
	}

	scrollToItem(index: number, behavior: ScrollBehavior = 'smooth') {
		if (!this.containerElement || index < 0 || index >= this.items.length) return;

		const targetScrollTop = index * this.itemHeight;
		this.containerElement.scrollTo({
			top: targetScrollTop,
			behavior
		});
	}
}

export class MemoryLeakDetector {
	private static intervals: Set<number> = new Set();
	private static timeouts: Set<number> = new Set();
	private static eventListeners: Map<Element, Map<string, Set<EventListener>>> = new Map();
	private static warnings: string[] = [];

	static registerInterval(intervalId: number) {
		this.intervals.add(intervalId);
	}

	static registerTimeout(timeoutId: number) {
		this.timeouts.add(timeoutId);
	}

	static registerEventListener(
		element: Element,
		eventType: string,
		listener: EventListener
	) {
		if (!this.eventListeners.has(element)) {
			this.eventListeners.set(element, new Map());
		}
		if (!this.eventListeners.get(element)?.has(eventType)) {
			this.eventListeners.get(element)?.set(eventType, new Set());
		}
		this.eventListeners.get(element)?.get(eventType)?.add(listener);
	}

	static unregisterEventListener(
		element: Element,
		eventType: string,
		listener: EventListener
	) {
		const elementListeners = this.eventListeners.get(element);
		if (!elementListeners) return;

		const eventListeners = elementListeners.get(eventType);
		if (!eventListeners) return;

		eventListeners.delete(listener);
		if (eventListeners.size === 0) {
			elementListeners.delete(eventType);
		}
		if (elementListeners.size === 0) {
			this.eventListeners.delete(element);
		}
	}

	static clearAllIntervals() {
		this.intervals.forEach(id => clearInterval(id));
		this.intervals.clear();
	}

	static clearAllTimeouts() {
		this.timeouts.forEach(id => clearTimeout(id));
		this.timeouts.clear();
	}

	static clearAllEventListeners() {
		this.eventListeners.forEach((eventMap, element) => {
			eventMap.forEach((listeners, eventType) => {
				listeners.forEach(listener => {
					element.removeEventListener(eventType, listener);
				});
			});
		});
		this.eventListeners.clear();
	}

	static detectLeaks(): string[] {
		this.warnings = [];

		if (this.intervals.size > 50) {
			this.warnings.push(`High number of intervals detected: ${this.intervals.size}`);
		}

		if (this.timeouts.size > 100) {
			this.warnings.push(`High number of timeouts detected: ${this.timeouts.size}`);
		}

		if (this.eventListeners.size > 200) {
			this.warnings.push(`High number of event listeners detected: ${this.eventListeners.size}`);
		}

		return this.warnings;
	}

	static getMemoryLeakReport(): string {
		const warnings = this.detectLeaks();
		if (warnings.length === 0) {
			return 'No memory leaks detected';
		}

		return `
Memory Leak Detection Report
============================
${warnings.map(w => `⚠️ ${w}`).join('\n')}
Total Intervals: ${this.intervals.size}
Total Timeouts: ${this.timeouts.size}
Total Event Listeners: ${this.eventListeners.size}
		`.trim();
	}

	static cleanup() {
		this.clearAllIntervals();
		this.clearAllTimeouts();
		this.clearAllEventListeners();
		this.warnings = [];
	}
}