import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BLOG_DIR = resolve(__dirname, '..');
const SRC_DIR = '/workspace/农业合作社/鹅王择乳的吠陀滥觞';
const PDF_SRC_DIR = '/workspace/农业合作社/quote';
const PDF_OUT_DIR = join(BLOG_DIR, 'public', 'pdf');
const VIEWER_DIR = join(BLOG_DIR, 'src', 'viewer');

const MAIN_MD = '夜鹭しくお願いいたします.md';
const NOTES = ['夜鹭しくお願いいたします.md', '原典汇总.md'];

const UNAVAILABLE_PDFS = ['丁福保_佛學大辭典(上).pdf', 'lueders1926__z2.pdf'];
const EXTRACT_RANGES = {};
const mdFiles = [MAIN_MD, ...NOTES.filter((n) => n !== MAIN_MD)];
const unique = new Set(mdFiles);

function walkWikilinks(text) {
	const refs = new Set();
	const re = /\[\[([^\[\]]+)\]\]/g;
	let m;
	while ((m = re.exec(text))) {
		const target = m[1].split('|')[0].trim();
		refs.add(target);
	}
	return [...refs];
}

// 收集所有 md 中引用的 PDF 文件名（含文件夹前缀的规范化）
function collectPdfRefs() {
	const refs = new Set();
	for (const f of unique) {
		const text = readFileSync(join(SRC_DIR, f), 'utf8');
		for (const target of walkWikilinks(text)) {
			const base = target.replace(/^.*\//, '').split('#')[0];
			if (/\.pdf$/i.test(base)) refs.add(base);
		}
	}
	return [...refs];
}

function extractPages(src, from, to, out) {
	execSync(
		`gs -sDEVICE=pdfwrite -dCompatibilityLevel=1.4 -dNOPAUSE -dQUIET -dBATCH -dFirstPage=${from} -dLastPage=${to} -sOutputFile=${JSON.stringify(out)} ${JSON.stringify(src)}`,
		{ stdio: 'inherit' },
	);
}

function prepare() {
	rmSync(PDF_OUT_DIR, { recursive: true, force: true });
	mkdirSync(PDF_OUT_DIR, { recursive: true });
	mkdirSync(VIEWER_DIR, { recursive: true });

	const manifest = { main: MAIN_MD, notes: {}, pdfs: {} };

	for (const f of unique) {
		const src = join(SRC_DIR, f);
		if (!existsSync(src)) {
			console.error('缺失 md:', src);
			continue;
		}
		const dest = join(VIEWER_DIR, 'notes', f);
		mkdirSync(dirname(dest), { recursive: true });
		copyFileSync(src, dest);
		manifest.notes[f.replace(/\.md$/, '')] = `notes/${f}`;
	}

	for (const name of collectPdfRefs()) {
		const src = join(PDF_SRC_DIR, name);
		if (UNAVAILABLE_PDFS.includes(name)) {
			manifest.pdfs[name] = { available: false };
			console.log('不可用(未上传):', name);
			continue;
		}
		if (!existsSync(src)) {
			manifest.pdfs[name] = { available: false };
			console.log('缺失(未找到):', name);
			continue;
		}
		const dest = join(PDF_OUT_DIR, name);
		if (EXTRACT_RANGES[name]) {
			const { from, to } = EXTRACT_RANGES[name];
			extractPages(src, from, to, dest);
			manifest.pdfs[name] = { available: true, offset: from };
			console.log(`提取 ${name} 页 ${from}-${to} (offset=${from})`);
		} else {
			copyFileSync(src, dest);
			manifest.pdfs[name] = { available: true };
			console.log('复制:', name);
		}
	}

	writeFileSync(join(VIEWER_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
	console.log('\nmanifest 已生成:', manifest.notes, Object.keys(manifest.pdfs).length, '个PDF');
}

prepare();
