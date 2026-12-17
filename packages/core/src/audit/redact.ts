const blockedKeys = new Set(['nationalid', 'national_id', 'citizenid', 'password', 'passwordhash', 'token', 'authorization']);
const allowedKeys = new Set(['personId', 'pages', 'start', 'end', 'unitType', 'workChanges', 'moduleCode', 'requestReference', 'reason', 'changedFields', 'status', 'organizationId', 'counts', 'bookingReference', 'roomId', 'dayCount', 'reference', 'itemId', 'vendorId', 'lineCount', 'leaveTypeCode', 'days', 'fiscalYear', 'rowsChanged', 'startDate', 'endDate', 'employmentTypeId', 'travelType', 'memberCount', 'travelId', 'firstSave', 'attachmentId', 'contentType', 'sizeBytes', 'registration', 'isActive', 'tripId', 'odometer', 'units', 'people', 'parentId', 'positionId', 'created', 'updated', 'roleName', 'previousRoleName', 'fromMode', 'toMode', 'fromColor', 'toColor', 'fromIcon', 'toIcon', 'serverVersion', 'migrationsApplied', 'conversationId', 'hasAttachment', 'selfApproval', 'stage', 'method', 'kind', 'notify', 'checkedOut', 'positions', 'rules', 'tag', 'triageLevelId', 'statusId', 'zoneId', 'commandRole', 'professionId', 'incidentId', 'exportKind', 'rows', 'datasets', 'documents', 'added', 'fy', 'records', 'publicHidden', 'deviceId', 'locationId', 'shiftTypeId', 'settingKeys', 'revoked', 'pttype', 'opd', 'ipd', 'replaced']);

export function redactAuditMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(metadata)
    .filter(([key]) => allowedKeys.has(key) && !blockedKeys.has(key.toLowerCase()))
    .map(([key, value]) => [key, redactValue(value)]));
}

function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return value.replace(/\b\d{13}\b/g, '[REDACTED]');
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, nestedValue]) => [key, blockedKeys.has(key.toLowerCase()) ? '[REDACTED]' : redactValue(nestedValue)]));
  return value;
}
