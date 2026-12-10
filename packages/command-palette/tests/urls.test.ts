import { describe, expect, it } from 'vitest';
import { apiUrl, collectionPath, createPath, iconOr, itemPath, pageOf, projectUrl, studioUrl } from '../src/core/urls';

describe('pageOf', () => {
	it.each([
		['/content/articles', { collection: 'articles', key: null, creating: false }],
		['/content/articles?bookmark=3', { collection: 'articles', key: null, creating: false }],
		['/content/articles/12', { collection: 'articles', key: '12', creating: false }],
		['/content/articles/12?version=draft', { collection: 'articles', key: '12', creating: false, version: 'draft' }],
		['/content/articles/12?bookmark=3&version=spring%20issue', { collection: 'articles', key: '12', creating: false, version: 'spring issue' }],
		['/content/articles/12?version=', { collection: 'articles', key: '12', creating: false }],
		['/content/articles/12?conversion=1', { collection: 'articles', key: '12', creating: false }],
		['/content/articles?version=draft', { collection: 'articles', key: null, creating: false }],
		['/content/articles/+?version=draft', { collection: 'articles', key: null, creating: true }],
		['/content/articles/+', { collection: 'articles', key: null, creating: true }],
		['/content/articles/a%2Fb', { collection: 'articles', key: 'a/b', creating: false }],
		['/content/articles/100%', { collection: 'articles', key: '100%', creating: false }],
		['/content/articles/12/preview', { collection: null, key: null, creating: false }],
		['/content', { collection: null, key: null, creating: false }],
		['/content/', { collection: null, key: null, creating: false }],
		['/users/12', { collection: null, key: null, creating: false }],
		['/settings/data-model/articles', { collection: null, key: null, creating: false }],
		['', { collection: null, key: null, creating: false }],
	])('%s', (address, expected) => {
		expect(pageOf(address)).toEqual({ path: address || '/', version: null, ...expected });
	});
});

describe('addresses', () => {
	it('finds the project above the Data Studio, at the root and under a path', () => {
		expect(projectUrl('https://cms.example.com', '/admin')).toBe('https://cms.example.com');
		expect(projectUrl('https://cms.example.com', '/admin/')).toBe('https://cms.example.com');
		expect(projectUrl('https://example.com/', '/cms/admin/')).toBe('https://example.com/cms');
		expect(projectUrl('http://127.0.0.1:8155', '/admin')).toBe('http://127.0.0.1:8155');
	});

	it('makes the endpoint of a collection and of an item', () => {
		expect(apiUrl('https://cms.example.com', 'articles')).toBe('https://cms.example.com/items/articles');
		expect(apiUrl('https://cms.example.com', 'articles', null)).toBe('https://cms.example.com/items/articles');
		expect(apiUrl('https://cms.example.com', 'articles', '12')).toBe('https://cms.example.com/items/articles/12');
		expect(apiUrl('https://cms.example.com', 'articles', 'a/b c')).toBe('https://cms.example.com/items/articles/a%2Fb%20c');
	});

	it('uses the own endpoint of a system collection', () => {
		expect(apiUrl('https://cms.example.com', 'directus_users', 'abc')).toBe('https://cms.example.com/users/abc');
		expect(apiUrl('https://cms.example.com', 'directus_files')).toBe('https://cms.example.com/files');
	});

	it('makes the address of a page of the Data Studio', () => {
		expect(studioUrl('https://cms.example.com', '/admin/', '/content/articles/12')).toBe('https://cms.example.com/admin/content/articles/12');
		expect(studioUrl('https://example.com', '/cms/admin', '/users/abc')).toBe('https://example.com/cms/admin/users/abc');
	});

	it('makes the paths of a collection, an item and a new item, with the modules of users and files', () => {
		expect(collectionPath('articles')).toBe('/content/articles');
		expect(itemPath('articles', 12)).toBe('/content/articles/12');
		expect(itemPath('articles', 'a/b')).toBe('/content/articles/a%2Fb');
		expect(createPath('articles')).toBe('/content/articles/+');
		expect(collectionPath('directus_users')).toBe('/users');
		expect(itemPath('directus_files', 'abc')).toBe('/files/abc');
	});
});

describe('iconOr', () => {
	it('lets through what looks like the name of an icon, and nothing else', () => {
		expect(iconOr('article', 'box')).toBe('article');
		expect(iconOr('local_fire_department', 'box')).toBe('local_fire_department');
		expect(iconOr('10k', 'box')).toBe('10k');
		expect(iconOr(null, 'box')).toBe('box');
		expect(iconOr(undefined, 'box')).toBe('box');
		expect(iconOr('', 'box')).toBe('box');
		expect(iconOr('<b>bold</b>', 'box')).toBe('box');
		expect(iconOr('a sentence which is no icon', 'box')).toBe('box');
		expect(iconOr(12, 'box')).toBe('box');
		expect(iconOr('x'.repeat(65), 'box')).toBe('box');
	});
});
