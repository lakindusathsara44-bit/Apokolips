# AMV School Attendance System — Complete Reconstruction

## Project status
- Existing web prototype: `/amv-school-attendance.html`
- Reconstruction mode: Complete System Reconstruction
- Current phase: Static inspection of the supplied Windows executable
- Source executable: `amv system.exe` (91,644,841 bytes; retained in the conversation upload, not committed to this repository)

## Evidence collected so far
- The supplied file is a 32-bit Windows PE executable.
- UPX 2.03 markers were identified.
- The executable contains an InstallSimple manifest identity.
- The manifest requests administrator privileges.
- A large appended data region is present after the PE image.
- These observations suggest an installer or self-extracting package, but the embedded application payload has not yet been extracted or identified.

## Known credential supplied by the owner
- `@admin123` was supplied as a possible AMV password.
- Its purpose is not yet verified: it may be an application login password or an installer/package password.
- Do not store this credential in application source, browser storage, logs, or public documentation beyond this private reconstruction note. Replace it with a secure credential strategy in the rebuilt application.

## Reconstruction objectives
1. Identify and extract the installer payload without executing it.
2. Inventory application binaries, resources, configuration files, and database files.
3. Identify the original database engine and schema.
4. Map student, class, attendance, reporting, and settings workflows from evidence.
5. Recreate the original interface and behavior in a responsive web application.
6. Add data import/export, backup/restore, validation, and audit-friendly operations where supported by the source behavior.
7. Verify the rebuilt system against observed original screens and workflows.

## Evidence ledger

| Area | Status | Notes |
|---|---|---|
| Executable format | Identified | PE32, x86 |
| Packaging | Partially identified | UPX markers and InstallSimple manifest |
| Embedded payload | Pending | Large appended data region |
| Original UI | Pending | Need extracted resources or screenshots |
| Database engine | Pending | Not yet identified |
| Database schema | Pending | Not yet identified |
| Student management | Pending | Existing prototype is not proof of original behavior |
| Class management | Pending | Existing prototype is not proof of original behavior |
| Attendance rules | Pending | Must be derived from source evidence |
| Reports | Pending | Must be derived from source evidence |
| Settings | Pending | Must be derived from source evidence |

## Important implementation rule
The current `amv-school-attendance.html` is an earlier browser prototype. It must not be described as an exact clone or complete reconstruction until the original application's screens, data model, and workflows have been verified.

## Next technical steps
- Inspect the PE overlay and identify package boundaries.
- Test UPX decompression on a copy of the executable.
- Search extracted files for database formats and application resources.
- If the package uses a password-protected archive, test the owner-supplied password against the identified archive format.
- Record hashes and extraction results so each finding is reproducible.

## Delivery target
A complete web-based AMV School Attendance System under Apokolips My Projects, developed on a feature branch and delivered through a pull request.
