export { selfAndDirectReports } from './scope.ts';
export {
  listEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  findByNationalId,
  EmployeeError,
  type EmployeeInput,
  type EmployeeSummary,
  type EmployeeUpdate,
  type ActorContext,
} from './employees.ts';
export {
  encryptPii,
  decryptPii,
  blindIndex,
  blindIndexCandidates,
  isIndexedWithPrimaryKey,
  isEncryptedWithPrimaryKey,
  UndecryptableError,
  normalizeIdentifier,
  maskNationalId,
  maskTaxId,
  maskBankAccount,
  revealPii,
  preparePii,
  looksMasked,
  MaskedValueError,
  InvalidIdentifierError,
  type PiiFields,
  type StoredPii,
} from './pii.ts';
export {
  parseImportFile,
  commitImport,
  getImportPreview,
  ImportError,
  type ImportPreview,
  type CommitResult,
} from './import.ts';
export {
  EMPLOYEE_COLUMNS,
  detectColumns,
  validateRow,
  parseExcelDate,
  normalizeHeader,
  type ColumnSpec,
  type ColumnMapping,
  type ParsedRow,
  type RowError,
} from './import-schema.ts';
export { buildEmployeeExport, type ExportOptions, type ExportResult } from './export.ts';
export {
  createContract,
  listExpiringContracts,
  scanContractReminders,
  ContractError,
  REMINDER_THRESHOLDS,
  type ContractInput,
  type ExpiringContract,
  type ReminderThreshold,
  type ReminderScanResult,
} from './contracts.ts';
export {
  listDepartments,
  createDepartment,
  listPositions,
  createPosition,
  placeEmployee,
  placementHistory,
  OrgError,
  type DepartmentNode,
  type PlacementInput,
} from './org.ts';
export {
  bulkUpdateEmployees,
  BulkTooLargeError,
  MAX_BULK_ROWS,
  type BulkChange,
  type BulkRowResult,
  type BulkUpdateResult,
} from './bulk-update.ts';
export {
  listDocuments,
  uploadDocument,
  readDocument,
  archiveDocument,
  expiringDocuments,
  sniffType,
  DocumentError,
  DOCUMENT_KINDS,
  MAX_DOCUMENT_BYTES,
  type DocumentKind,
  type DocumentSummary,
  type UploadInput,
} from './documents.ts';
export { scanDocumentReminders } from './document-reminders.ts';
export {
  prepareRowPii,
  buildRawForStorage,
  type StoredRow,
  discardStalePreviews,
  PREVIEW_MAX_AGE_DAYS,
  type DiscardResult,
} from './import.ts';
