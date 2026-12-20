# Testing & Release Checklist

## Otomatis

```powershell
npm run typecheck   # TypeScript, 0 error
npm run test:rust   # cargo test: parser LRC, versi, migrasi DB, durasi focus
npm run build       # build frontend production