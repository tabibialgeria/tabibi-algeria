# Security Specification for Tabibi (طبيبي)

## Data Invariants
1. A doctor profile can only be created by an authenticated user.
2. The `ownerId` of a doctor profile must match the creator's UID.
3. Only admins can toggle the `isActive` field.
4. Doctors can only update their own profiles.
5. `isPhoneVerified` should only be set to true if the backend/logic verifies it (though in rules we might restrict who can write it).
6. Admins have full read/write access to all profiles.
7. Unauthenticated users (Patients) can only read `isActive` profiles.

## The Dirty Dozen Payloads

### Doctor Collection (`/doctors/{doctorId}`)

1. **Identity Spoofing (Create)**: User A tries to create a profile with `ownerId` of User B.
   - Expected: `PERMISSION_DENIED`
2. **Identity Spoofing (Update)**: User A tries to update User B's profile.
   - Expected: `PERMISSION_DENIED`
3. **Privilege Escalation (Create)**: User A tries to create a profile with `isActive: true`.
   - Expected: `PERMISSION_DENIED` (Must default to false or be rejected if field present during non-admin create)
4. **Privilege Escalation (Update)**: User A tries to change `isActive` from `false` to `true`.
   - Expected: `PERMISSION_DENIED`
5. **Resource Poisoning**: User A tries to inject a 2MB string into the `address` field.
   - Expected: `PERMISSION_DENIED` (Size check)
6. **ID Poisoning**: User A tries to use a 1KB string as a document ID.
   - Expected: `PERMISSION_DENIED` (isValidId)
7. **Bypassing Invariants**: User A tries to update `ownerId` to someone else after creation.
   - Expected: `PERMISSION_DENIED`
8. **Unauthorized Deletion**: User A tries to delete someone else's profile.
   - Expected: `PERMISSION_DENIED`
9. **Query Scraping (List)**: Unauthenticated user tries to list all profiles including inactive ones.
   - Expected: `PERMISSION_DENIED` (Read must be restricted to `isActive == true` for public)
10. **State Shortcutting**: User A tries to set `isPhoneVerified: true` without actual verification logic (in rules, we might restrict this field to specific conditions).
    - Expected: `PERMISSION_DENIED`
11. **PII Leak**: Unauthenticated user tries to read a specific doctor's `personalPhone` (if we consider it private).
    - Expected: `PERMISSION_DENIED` (unless public choice)
12. **Admin Spoofing**: User A tries to create an entry in `/admins/` to gain privileges.
    - Expected: `PERMISSION_DENIED`

## Required Rules (Draft)
- `doctors`:
  - Read: `if resource.data.isActive == true || isAdmin() || (isSignedIn() && resource.data.ownerId == request.auth.uid)`
  - Create: `if isSignedIn() && incoming().ownerId == request.auth.uid && incoming().isActive == false`
  - Update: `if isAdmin() || (isSignedIn() && existing().ownerId == request.auth.uid && incoming().ownerId == existing().ownerId && (isAdmin() || !incoming().diff(existing()).affectedKeys().hasAny(['isActive', 'isPhoneVerified'])))`
