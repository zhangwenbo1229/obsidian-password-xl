/**
 * Password Card Interface
 * Represents a password card with all its properties
 */
export interface PasswordCard {
	id: string;
	title: string;
	username?: string;
	password?: string;
	encryptedPassword?: string;
	email?: string;
	url?: string;
	notes?: string;
	tags?: string[];
	customFields?: Record<string, string>;
	isEncrypted?: boolean;
	isLocked?: boolean;
	sourcePath?: string;
	/** User-defined display name of the configured storage file. */
	storagePathName?: string;
	createdAt: number;
	updatedAt: number;
}

/**
 * Password Data Interface
 * Represents a single password entry with all required fields
 */
export interface PasswordData {
	id?: string;
	name: string;
	url: string;
	username: string;
	password: string;
	tags: string[];
	notes: string;
	customFields: Record<string, string>;
}

/**
 * Custom Field Interface
 * Represents a custom field in password data
 */
export interface CustomField {
	name: string;
	content: string;
}

/**
 * File Path Configuration
 * Represents a single file path for password storage
 */
export interface FilePathConfig {
	path: string;
	name: string;
	isRelative: boolean;
	createdAt: number;
	lastAccessed: number;
}

/**
 * Plugin Settings Interface
 * Configuration options for the Password Card Manager plugin
 */
export interface PasswordCardManagerSettings {
	// Storage settings
	storageFilePaths: FilePathConfig[];
	defaultStoragePath: string;
	tags: Tag[];
	favorites: FavoritesData;
	
	// Language settings
	language: 'auto' | 'zh-CN' | 'en-US';
	
	// Encryption settings
	enableEncryption: boolean;
	encryptionAlgorithm: 'AES-256-GCM';
	encryptionKeyHint?: string;
	encryptionKeyVerifier?: string;
	encryptionKeyTimeout: number;
	
	// Security settings
	showPasswordPreview: boolean;
	clipboardClearTimeout: number;
	autoHidePassword: boolean;
	autoHideTimeout: number;
	confirmSensitiveActions: boolean;
	
	// UI settings
	cardLayoutPreference: 'grid' | 'list';
	passwordVisibilityDefault: 'hidden' | 'visible';
	themeColor: string;
	
	// Advanced settings
	enableAutoBackup: boolean;
	backupFrequency: number;
	maxBackupCount: number;
	autoBackupPath: string;
	
	// Import/Export settings
	enableExportEncryption: boolean;
	exportIncludeMetadata: boolean;
}

/**
 * Card Storage Interface
 * Manages persistence and retrieval of password cards
 */
export interface CardStorage {
	saveCard(card: PasswordCard): Promise<void>;
	getCard(id: string): Promise<PasswordCard | null>;
	getAllCards(): Promise<PasswordCard[]>;
	deleteCard(id: string): Promise<void>;
	updateCard(id: string, updates: Partial<PasswordCard>): Promise<void>;
	searchCards(query: string): Promise<PasswordCard[]>;
}

/**
 * Encryption Service Interface
 * Handles encryption and decryption of sensitive data
 */
export interface EncryptionService {
	encrypt(data: string): Promise<string>;
	decrypt(encryptedData: string): Promise<string>;
	generateKey(): Promise<void>;
	hasKey(): boolean;
}

/**
 * Clipboard Service Interface
 * Manages secure clipboard operations with auto-clear
 */
export interface ClipboardService {
	copyToClipboard(text: string, timeout?: number): Promise<void>;
	clearClipboard(): Promise<void>;
}

/**
 * Card Validation Result
 * Result of validating a password card
 */
export interface ValidationResult {
	isValid: boolean;
	errors: string[];
	warnings: string[];
}

/**
 * Password Strength
 * Represents password strength analysis
 */
export interface PasswordStrength {
	score: number;
	level: 'weak' | 'fair' | 'good' | 'strong';
	suggestions: string[];
}

/**
 * Tag Interface
 * Represents a tag with hierarchical structure and metadata
 */
export interface Tag {
	id: string;
	name: string;
	parentId?: string;
	color?: string;
	icon?: string;
	description?: string;
	usageCount: number;
	createdAt: number;
	updatedAt: number;
	children?: Tag[];
}

/**
 * Tag Tree Node
 * Represents a tag in tree structure for UI rendering
 */
export interface TagTreeNode {
	tag: Tag;
	children: TagTreeNode[];
	expanded: boolean;
	checked: boolean;
	visible: boolean;
}

/**
 * Tag Filter Config
 * Configuration for tag filtering
 */
export interface TagFilterConfig {
	selectedTags: string[];
	filterMode: 'OR' | 'AND';
	includeUntagged: boolean;
}

/**
 * Tag Edit Dialog Data
 * Data for tag creation/editing
 */
export interface TagEditData {
	id?: string;
	name: string;
	parentId?: string;
	color?: string;
	icon?: string;
	description?: string;
}

/**
 * Tag Statistics
 * Usage statistics for tags
 */
export interface TagStatistics {
	tagId: string;
	usageCount: number;
	lastUsed: number;
	relatedTags: string[];
}

/**
 * Favorite Item
 * Represents a favorited password card
 */
export interface FavoriteItem {
	cardId: string;
	cardTitle: string;
	order: number;
	addedAt: number;
	lastAccessed: number;
}

/**
 * Favorites Data
 * Structure for storing favorites
 */
export interface FavoritesData {
	items: FavoriteItem[];
	version: string;
	lastUpdated: number;
}

/**
 * Favorites Config
 * Configuration for favorites component
 */
export interface FavoritesConfig {
	enableDragDrop: boolean;
	maxFavorites: number;
	showStatistics: boolean;
	enableGroups: boolean;
}

/**
 * Favorite Action Type
 * Types of actions that can be performed on favorites
 */
export type FavoriteAction = 'add' | 'remove' | 'reorder' | 'clear' | 'locate';
