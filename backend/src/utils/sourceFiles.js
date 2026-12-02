import path from 'node:path';

export function sourceFilePath(source) {
  const storedName = source.filename || source.file_path || '';
  const filename = path.posix.basename(storedName.replace(/\\/g, '/'));
  if (!filename || filename === '.' || filename === '..') return null;
  return path.resolve(process.env.UPLOAD_DIR || 'uploads', filename);
}
