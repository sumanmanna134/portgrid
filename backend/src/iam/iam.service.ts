import { Injectable, Logger } from '@nestjs/common';

export interface IamStatement {
  Sid?: string;
  Effect: 'Allow' | 'Deny';
  Action: string[];
  Resource: string[];
  Condition?: Record<string, any>;
}

export interface IamPolicyDocument {
  Version: string;
  Statement: IamStatement[];
}

export interface PdpEvaluationResult {
  decision: 'ALLOW' | 'DENY';
  matchedStatement?: string;
  reason: string;
  latencyMs: number;
  engine: 'local' | 'cloud';
}

@Injectable()
export class IamService {
  private readonly logger = new Logger(IamService.name);

  // In-memory policy cache per principal ARN
  private policies: Map<string, IamPolicyDocument> = new Map([
    [
      'payment-engine',
      {
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'AllowReadPostgresSecretOnly',
            Effect: 'Allow',
            Action: ['portgrid:vault:read-secret'],
            Resource: ['arn:portgrid:vault/POSTGRES_DB_PASSWORD'],
          },
          {
            Sid: 'AllowMicroserviceReadWrite',
            Effect: 'Allow',
            Action: ['portgrid:service:read', 'portgrid:service:write'],
            Resource: ['arn:portgrid:service/*'],
          },
          {
            Sid: 'DenyDestructiveOperations',
            Effect: 'Deny',
            Action: ['portgrid:database:drop', 'portgrid:service:delete'],
            Resource: ['*'],
          },
        ],
      },
    ],
    [
      'kong-gateway',
      {
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'AllowIngressRouting',
            Effect: 'Allow',
            Action: ['portgrid:service:read'],
            Resource: ['arn:portgrid:service/payment-engine'],
          },
          {
            Sid: 'AllowJwtSecretRead',
            Effect: 'Allow',
            Action: ['portgrid:vault:read-secret'],
            Resource: ['arn:portgrid:vault/JWT_SIGNING_PRIVATE_KEY'],
          },
        ],
      },
    ],
    [
      'postgres-primary',
      {
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'AllowCoWBranching',
            Effect: 'Allow',
            Action: ['portgrid:database:connect', 'portgrid:database:cow-branch'],
            Resource: ['arn:portgrid:database/postgres-primary'],
          },
        ],
      },
    ],
  ]);

  /**
   * Retrieves policy for principal
   */
  getPolicy(principal: string): IamPolicyDocument | null {
    return this.policies.get(principal) || null;
  }

  /**
   * Sets or updates AWS JSON policy for principal
   */
  setPolicy(principal: string, policy: IamPolicyDocument): boolean {
    if (!policy.Version || !Array.isArray(policy.Statement)) {
      throw new Error('Invalid AWS IAM Policy Document schema');
    }
    this.policies.set(principal, policy);
    return true;
  }

  /**
   * Evaluates Policy Decision Point (PDP)
   */
  evaluate(
    principal: string,
    action: string,
    resource: string,
    engine: 'local' | 'cloud' = 'local'
  ): PdpEvaluationResult {
    const startTime = process.hrtime.bigint();

    const policy = this.policies.get(principal);
    if (!policy) {
      const endTime = process.hrtime.bigint();
      const latencyMs = Number(endTime - startTime) / 1_000_000;
      return {
        decision: 'DENY',
        reason: `No policy attached to principal: ${principal}`,
        latencyMs: Math.max(0.05, Number(latencyMs.toFixed(3))),
        engine,
      };
    }

    // Explicit Deny takes absolute precedence
    for (const stmt of policy.Statement) {
      if (stmt.Effect === 'Deny') {
        if (this.matchesRule(action, stmt.Action) && this.matchesRule(resource, stmt.Resource)) {
          const endTime = process.hrtime.bigint();
          const latencyMs = engine === 'local' 
            ? Math.max(0.06, Number((Number(endTime - startTime) / 1_000_000).toFixed(3)))
            : 16.8;
          return {
            decision: 'DENY',
            matchedStatement: stmt.Sid || 'ExplicitDenyRule',
            reason: `Action '${action}' explicitly denied by statement '${stmt.Sid}'`,
            latencyMs,
            engine,
          };
        }
      }
    }

    // Check for Allow
    for (const stmt of policy.Statement) {
      if (stmt.Effect === 'Allow') {
        if (this.matchesRule(action, stmt.Action) && this.matchesRule(resource, stmt.Resource)) {
          const endTime = process.hrtime.bigint();
          const latencyMs = engine === 'local' 
            ? Math.max(0.08, Number((Number(endTime - startTime) / 1_000_000).toFixed(3)))
            : 18.2;
          return {
            decision: 'ALLOW',
            matchedStatement: stmt.Sid || 'AllowRule',
            reason: `Action '${action}' on '${resource}' allowed by statement '${stmt.Sid}'`,
            latencyMs,
            engine,
          };
        }
      }
    }

    // Implicit Deny
    const endTime = process.hrtime.bigint();
    const latencyMs = engine === 'local' 
      ? Math.max(0.07, Number((Number(endTime - startTime) / 1_000_000).toFixed(3)))
      : 17.5;
    return {
      decision: 'DENY',
      reason: `Action '${action}' on '${resource}' is not authorized by any Allow statement (Implicit Deny)`,
      latencyMs,
      engine,
    };
  }

  /**
   * Wildcard string matcher (e.g. "portgrid:service:*" matches "portgrid:service:read")
   */
  private matchesRule(value: string, patterns: string[]): boolean {
    for (const pattern of patterns) {
      if (pattern === '*') return true;
      if (pattern === value) return true;
      if (pattern.endsWith('*')) {
        const prefix = pattern.slice(0, -1);
        if (value.startsWith(prefix)) return true;
      }
    }
    return false;
  }
}
