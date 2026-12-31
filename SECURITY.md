# Security Policy

## Security Model

**Biblioteca de repasos** is designed as a **local-first, single-user workbench**:

- `servidor.py` binds exclusively to `127.0.0.1` (loopback) and enforces local-request checks on mutating `POST` routes.
- Uploaded attachments in the optional PDF reader are validated by **magic bytes** (`sniff_attachment_type`), allowing only safe inline image formats (`PNG`, `JPEG`, `GIF`, `WebP`) and `PDF` within strict byte limits.
- Path traversal checks guard `/recursos/`, `/pizarras/`, `/libros/`, and `/web/` routes.
- Do **not** expose `servidor.py` directly to the public internet without a proper reverse proxy and authentication layer; it has no multi-user auth.

## Reporting a Vulnerability

Please report security issues privately through GitHub's **Security Advisories** ("Report a vulnerability") on this repository rather than opening a public issue. Include:

- Affected file(s) or endpoint(s)
- Minimal reproduction steps
- Potential impact

Valid reports will be acknowledged and patched on `main` as promptly as possible.
