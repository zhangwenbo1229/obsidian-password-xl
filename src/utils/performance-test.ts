import { PerformanceOptimizer, MemoryLeakDetector } from './performance-optimizer';
import { PasswordCard } from '../types';

export class PerformanceTestSuite {
	private testResults: Map<string, any> = new Map();
	private passwordCardMockData: PasswordCard[] = [];

	constructor() {
		this.generateMockData();
	}

	generateMockData(count: number = 1000) {
		this.passwordCardMockData = Array.from({ length: count }, (_, i) => ({
			id: `test-card-${i}`,
			title: `Test Password ${i}`,
			username: `user${i}@example.com`,
			password: `password${i}`,
			url: `https://example${i}.com`,
			tags: [`tag${i % 10}`, `test${i % 5}`],
			notes: `Test notes for card ${i}`,
			createdAt: Date.now() - Math.random() * 10000000,
			updatedAt: Date.now() - Math.random() * 1000000,
			customFields: {}
		}));
	}

	async runAllTests() {
		console.log('🚀 Starting Performance Test Suite...');
		
		await this.testStartupTime();
		await this.testCardRenderingPerformance();
		await this.testSearchPerformance();
		await this.testMemoryLeaks();
		await this.testDebounceThrottle();
		
		this.generateTestReport();
	}

	async testStartupTime() {
		console.log('📊 Testing startup time...');
		
		PerformanceOptimizer.initialize();
		const startTime = performance.now();
		
		await new Promise(resolve => setTimeout(resolve, 100));
		
		const endTime = performance.now();
		const startupTime = PerformanceOptimizer.recordStartupTime();
		
		this.testResults.set('startupTime', {
			duration: startupTime,
			passed: startupTime < 1000,
			benchmark: '< 1000ms'
		});
		
		console.log(`✅ Startup time: ${startupTime.toFixed(2)}ms`);
	}

	async testCardRenderingPerformance() {
		console.log('📊 Testing card rendering performance...');
		
		const testSizes = [10, 50, 100, 500];
		const renderResults: any = [];
		
		for (const size of testSizes) {
			const testData = this.passwordCardMockData.slice(0, size);
			
			let renderTime = 0;
			PerformanceOptimizer.measureRenderTime(() => {
				const container = document.createElement('div');
				testData.forEach((card, index) => {
					const cardElement = document.createElement('div');
					cardElement.className = 'test-card';
					cardElement.textContent = card.title;
					cardElement.dataset.index = index.toString();
					container.appendChild(cardElement);
				});
				return container;
			}, (time) => {
				renderTime = time;
			});
			
			renderResults.push({
				size,
				renderTime,
				passed: renderTime < (size * 10)
			});
		}
		
		this.testResults.set('cardRendering', renderResults);
		console.log('✅ Card rendering test completed');
	}

	async testSearchPerformance() {
		console.log('📊 Testing search performance...');
		
		const searchQueries = [
			'test',
			'user@example.com',
			'tag1',
			'password100'
		];
		
		const searchResults: any = [];
		
		for (const query of searchQueries) {
			let searchTime = 0;
			PerformanceOptimizer.measureSearchTime(() => {
				return this.passwordCardMockData.filter(card => 
					card.title.includes(query) ||
					card.username?.includes(query) ||
					card.tags?.some(tag => tag.includes(query))
				);
			}, (time) => {
				searchTime = time;
			});
			
			searchResults.push({
				query,
				searchTime,
				passed: searchTime < 100
			});
		}
		
		this.testResults.set('searchPerformance', searchResults);
		console.log('✅ Search performance test completed');
	}

	async testMemoryLeaks() {
		console.log('📊 Testing for memory leaks...');
		
		const initialMemory = PerformanceOptimizer.getMemoryUsage();
		const initialListeners = PerformanceOptimizer.getEventListenerCount();
		
		const testIntervals: number[] = [];
		const testTimeouts: number[] = [];
		
		for (let i = 0; i < 10; i++) {
			const intervalId = window.setInterval(() => {}, 1000);
			testIntervals.push(intervalId);
			MemoryLeakDetector.registerInterval(intervalId);
			
			const timeoutId = window.setTimeout(() => {}, 1000);
			testTimeouts.push(timeoutId);
			MemoryLeakDetector.registerTimeout(timeoutId);
		}
		
		const testElement = document.createElement('div');
		const testListener = () => {};
		testElement.addEventListener('click', testListener);
		MemoryLeakDetector.registerEventListener(testElement, 'click', testListener);
		
		const afterSetupMemory = PerformanceOptimizer.getMemoryUsage();
		
		MemoryLeakDetector.clearAllIntervals();
		MemoryLeakDetector.clearAllTimeouts();
		MemoryLeakDetector.clearAllEventListeners();
		
		const finalMemory = PerformanceOptimizer.getMemoryUsage();
		
		const memoryLeakTest = {
			initialMemory,
			afterSetupMemory,
			finalMemory,
			memoryIncrease: afterSetupMemory - initialMemory,
			memoryCleared: finalMemory <= initialMemory * 1.1,
			passed: finalMemory <= initialMemory * 1.1
		};
		
		this.testResults.set('memoryLeaks', memoryLeakTest);
		console.log('✅ Memory leak test completed');
	}

	async testDebounceThrottle() {
		console.log('📊 Testing debounce and throttle functions...');
		
		let debounceCount = 0;
		const debouncedFn = PerformanceOptimizer.debounce(() => {
			debounceCount++;
		}, 100);
		
		const startTime = performance.now();
		
		for (let i = 0; i < 10; i++) {
			debouncedFn();
			await new Promise(resolve => setTimeout(resolve, 10));
		}
		
		await new Promise(resolve => setTimeout(resolve, 200));
		
		const debounceTime = performance.now() - startTime;
		const debounceResult = {
			calls: 10,
			executions: debounceCount,
			expectedExecutions: 1,
			timeTaken: debounceTime,
			passed: debounceCount === 1
		};
		
		let throttleCount = 0;
		const throttledFn = PerformanceOptimizer.throttle(() => {
			throttleCount++;
		}, 100);
		
		const throttleStartTime = performance.now();
		
		for (let i = 0; i < 10; i++) {
			throttledFn();
			await new Promise(resolve => setTimeout(resolve, 20));
		}
		
		const throttleTime = performance.now() - throttleStartTime;
		const throttleResult = {
			calls: 10,
			executions: throttleCount,
			expectedExecutions: 3,
			timeTaken: throttleTime,
			passed: throttleCount >= 2 && throttleCount <= 4
		};
		
		this.testResults.set('debounceThrottle', {
			debounce: debounceResult,
			throttle: throttleResult,
			passed: debounceResult.passed && throttleResult.passed
		});
		
		console.log('✅ Debounce and throttle test completed');
	}

	generateTestReport() {
		console.log('\n📋 PERFORMANCE TEST REPORT');
		console.log('========================\n');
		
		let totalTests = 0;
		let passedTests = 0;
		
		this.testResults.forEach((result, testName) => {
			totalTests++;
			let passed = false;
			let details = '';
			
			switch (testName) {
				case 'startupTime':
					passed = result.passed;
					details = `Duration: ${result.duration.toFixed(2)}ms (Benchmark: ${result.benchmark})`;
					break;
					
				case 'cardRendering':
					passed = result.every((r: any) => r.passed);
					details = result.map((r: any) => 
						`${r.size} cards: ${r.renderTime.toFixed(2)}ms`
					).join(', ');
					break;
					
				case 'searchPerformance':
					passed = result.every((r: any) => r.passed);
					details = result.map((r: any) => 
						`"${r.query}": ${r.searchTime.toFixed(2)}ms`
					).join(', ');
					break;
					
				case 'memoryLeaks':
					passed = result.passed;
					details = `Memory change: ${result.memoryIncrease.toFixed(2)}MB (Initial: ${result.initialMemory.toFixed(2)}MB, Final: ${result.finalMemory.toFixed(2)}MB)`;
					break;
					
				case 'debounceThrottle':
					passed = result.passed;
					details = `Debounce: ${result.debounce.executions}/${result.debounce.calls}, Throttle: ${result.throttle.executions}/${result.throttle.calls}`;
					break;
			}
			
			if (passed) passedTests++;
			
			console.log(`${passed ? '✅' : '❌'} ${testName}: ${passed ? 'PASSED' : 'FAILED'}`);
			console.log(`   ${details}\n`);
		});
		
		console.log('========================');
		console.log(`Total: ${passedTests}/${totalTests} tests passed`);
		console.log(`Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%\n`);
		
		this.showMemoryPerformanceReport();
	}

	showMemoryPerformanceReport() {
		console.log('📊 Memory Performance Report:');
		console.log('============================');
		
		const metrics = PerformanceOptimizer.getMetrics();
		const avgMetrics = PerformanceOptimizer.getAverageMetrics();
		
		console.log(`Current Memory Usage: ${PerformanceOptimizer.getMemoryUsage().toFixed(2)}MB`);
		console.log(`DOM Node Count: ${PerformanceOptimizer.getDOMNodeCount()}`);
		console.log(`Event Listener Count: ${PerformanceOptimizer.getEventListenerCount()}`);
		
		if (metrics.length > 0) {
			console.log(`\nAverage Metrics (${metrics.length} samples):`);
			console.log(`- Memory: ${avgMetrics.memoryUsage?.toFixed(2)}MB`);
			console.log(`- DOM Nodes: ${avgMetrics.domNodeCount?.toFixed(0)}`);
			console.log(`- Event Listeners: ${avgMetrics.eventListenerCount?.toFixed(0)}`);
		}
		
		const memoryLeakReport = MemoryLeakDetector.getMemoryLeakReport();
		console.log(`\n${memoryLeakReport}`);
	}

	exportResults(): string {
		const results: any = {};
		this.testResults.forEach((value, key) => {
			results[key] = value;
		});
		
		return JSON.stringify({
			timestamp: new Date().toISOString(),
			results,
			summary: {
				totalTests: this.testResults.size,
				passedTests: Array.from(this.testResults.values()).filter(r => 
					typeof r === 'object' && 'passed' in r ? (r as any).passed : false
				).length,
				memoryUsage: PerformanceOptimizer.getMemoryUsage(),
				domNodeCount: PerformanceOptimizer.getDOMNodeCount(),
				eventListenerCount: PerformanceOptimizer.getEventListenerCount()
			}
		}, null, 2);
	}

	async runBenchmarkTest(iterations: number = 5) {
		console.log(`🎯 Running benchmark test (${iterations} iterations)...`);
		
		const benchmarkResults: any = [];
		
		for (let i = 0; i < iterations; i++) {
			const iterationStart = performance.now();
			
			PerformanceOptimizer.initialize();
			
			const testCards = this.passwordCardMockData.slice(0, 100);
			
			const renderTime = PerformanceOptimizer.measureRenderTime(() => {
				const container = document.createElement('div');
				testCards.forEach((card, index) => {
					const cardElement = document.createElement('div');
					cardElement.textContent = card.title;
					container.appendChild(cardElement);
				});
				return container;
			});
			
			const searchTime = PerformanceOptimizer.measureSearchTime(() => {
				return testCards.filter(card => card.title.includes('test'));
			});
			
			const iterationEnd = performance.now();
			const totalIterationTime = iterationEnd - iterationStart;
			
			benchmarkResults.push({
				iteration: i + 1,
				renderTime,
				searchTime,
				totalTime: totalIterationTime
			});
			
			PerformanceOptimizer.clearMetrics();
		}
		
		const avgRenderTime = benchmarkResults.reduce((sum: number, r: any) => sum + r.renderTime, 0) / iterations;
		const avgSearchTime = benchmarkResults.reduce((sum: number, r: any) => sum + r.searchTime, 0) / iterations;
		const avgTotalTime = benchmarkResults.reduce((sum: number, r: any) => sum + r.totalTime, 0) / iterations;
		
		console.log('\n📊 Benchmark Results:');
		console.log('====================');
		console.log(`Average Render Time: ${avgRenderTime.toFixed(2)}ms`);
		console.log(`Average Search Time: ${avgSearchTime.toFixed(2)}ms`);
		console.log(`Average Total Time: ${avgTotalTime.toFixed(2)}ms`);
		
		benchmarkResults.forEach((result: any) => {
			console.log(`Iteration ${result.iteration}: ${result.totalTime.toFixed(2)}ms (Render: ${result.renderTime.toFixed(2)}ms, Search: ${result.searchTime.toFixed(2)}ms)`);
		});
		
		return benchmarkResults;
	}
}

export async function runPerformanceTests() {
	const testSuite = new PerformanceTestSuite();
	await testSuite.runAllTests();
	return testSuite.exportResults();
}

export function createPerformanceMonitor() {
	let monitoringInterval: number;
	
	const startMonitoring = (interval: number = 5000) => {
		monitoringInterval = window.setInterval(() => {
			const metrics = {
				memoryUsage: PerformanceOptimizer.getMemoryUsage(),
				domNodeCount: PerformanceOptimizer.getDOMNodeCount(),
				eventListenerCount: PerformanceOptimizer.getEventListenerCount(),
				timestamp: Date.now()
			};
			
			console.log('📊 Performance Metrics:', metrics);
		}, interval);
	};
	
	const stopMonitoring = () => {
		if (monitoringInterval) {
			clearInterval(monitoringInterval);
		}
	};
	
	return {
		startMonitoring,
		stopMonitoring
	};
}