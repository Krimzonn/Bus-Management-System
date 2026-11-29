-- Slice 13: operational reports. Reporting owns no tables (it is read-only), so
-- this migration only registers capabilities and assigns them to the roles in the
-- IMPLEMENTATION_SLICES.md permission baseline ("Operational reports": Admin,
-- Administrative Staff and Transportation Manager). No runtime grants are needed.
INSERT INTO iam_capabilities (capability_key)
VALUES ('view-reports'), ('export-reports')
ON CONFLICT (capability_key) DO NOTHING;

INSERT INTO iam_role_capabilities (role_id, capability_id)
SELECT r.id, c.id
FROM iam_roles r
JOIN iam_capabilities c
  ON r.role_key IN ('admin', 'administrative_staff', 'transportation_manager')
 AND c.capability_key IN ('view-reports', 'export-reports')
ON CONFLICT DO NOTHING;