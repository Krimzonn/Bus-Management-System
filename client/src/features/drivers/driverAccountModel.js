// Text and helpers for the driver account-linking section. The backend decides
// eligibility and uniqueness; this file only chooses readable wording and builds
// the dropdown list.

import { ApiError, errorMessage } from "../../services/api.js";

const ACCOUNT_LINK_ERRORS = {
  ACCOUNT_NOT_ELIGIBLE_FOR_DRIVER_LINK:
    "That account cannot be linked to a driver. Choose an active account that has the Driver role.",
  DRIVER_ACCOUNT_ALREADY_LINKED:
    "That account is already linked to another driver record. Unlink it there first, or choose a different account.",
  DRIVER_ARCHIVED:
    "This driver is archived. An archived driver can be unlinked but cannot be given a new account.",
  DRIVER_NOT_FOUND: "This driver no longer exists. Refresh the list.",
  INVALID_DRIVER_ID: "This driver identifier is not valid.",
  INVALID_ACCOUNT_ID: "Choose a valid account.",
  INVALID_INPUT:
    "The account link was not accepted. Choose an account and try again.",
};

export function driverAccountErrorMessage(error) {
  if (
    error instanceof ApiError &&
    Object.hasOwn(ACCOUNT_LINK_ERRORS, error.code)
  ) {
    return ACCOUNT_LINK_ERRORS[error.code];
  }
  return errorMessage(error);
}

// Active accounts with the Driver role, excluding the account already linked to
// this driver. The backend still checks the capability on every save.
export function eligibleAccounts(accounts, excludeId = null) {
  if (!Array.isArray(accounts)) return [];
  return accounts
    .filter(
      (account) =>
        account &&
        account.role === "driver" &&
        account.isActive === true &&
        account.id !== excludeId,
    )
    .sort((a, b) => String(a.email).localeCompare(String(b.email)));
}

export const accountLabel = (account) => `${account.email} (ID ${account.id})`;
