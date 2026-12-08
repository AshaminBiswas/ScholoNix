import "server-only";
import { TenantMismatchError } from "@/lib/errors";
import { getTenantContext, hasTenantContext } from "@/server/tenant/tenant-context";

/**
 * Base abstract repository class for tenant-scoped database entities.
 * Resolves tenant scope from the active verified context. Explicit IDs are only
 * accepted when they agree with that context; callers without a context must
 * still provide an explicitly authorized tenant ID.
 */
export abstract class BaseTenantRepository {
  /**
   * Resolves the verified tenant schoolId for the current execution context.
   */
  protected getSchoolId(explicitSchoolId?: string): string {
    const explicit = explicitSchoolId?.trim();
    if (hasTenantContext()) {
      const contextSchoolId = getTenantContext().schoolId;
      if (explicit && explicit !== contextSchoolId) {
        throw new TenantMismatchError("Repository tenant does not match the active tenant context.");
      }
      return contextSchoolId;
    }
    if (explicit) return explicit;
    return getTenantContext().schoolId;
  }

  /**
   * Enriches query parameters with the active school tenant filter.
   */
  protected withTenantScope<T extends Record<string, unknown>>(
    filter: T,
    explicitSchoolId?: string,
  ): T & { schoolId: string } {
    return {
      ...filter,
      schoolId: this.getSchoolId(explicitSchoolId),
    };
  }
}
