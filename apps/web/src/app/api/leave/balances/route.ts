import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ErrorCode, ErrorReason } from '@hrms/contracts';
import { readBalances, adjustBalance, readLedger, LeaveError } from '@hrms/core/leave';
import { defineRoute, apiError } from '@/lib/define-route.ts';
import { leaveErrorResponse } from '@/lib/leave-error.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MANAGE = 'leave.balance.manage';

/**
 * Saldo cuti.
 *
 * Tanpa `employeeId`, mengembalikan saldo penanya sendiri. Dengan `employeeId`,
 * menuntut izin kelola — saldo cuti orang lain adalah informasi kepegawaian,
 * bukan informasi umum, dan mengetahui sisa cuti seseorang cukup untuk menduga
 * hal-hal tentang kesehatan atau urusan keluarganya.
 */
export const GET = defineRoute('GET /api/leave/balances', async (req, ctx) => {
  const url = new URL(req.url);
  const requested = url.searchParams.get('employeeId');
  const year = Number(url.searchParams.get('year') ?? new Date().getFullYear());

  const me = await ctx.tx.employee.findFirst({
    where: { tenantId: ctx.tenantId, email: ctx.email },
    select: { id: true },
  });

  let employeeId = requested;
  if (!employeeId) {
    if (!me) {
      return apiError(
        404,
        ErrorCode.NOT_FOUND,
        'This account is not linked to an employee record',
        ctx.correlationId,
        undefined,
        ErrorReason.ACCOUNT_NOT_LINKED,
      );
    }
    employeeId = me.id;
  } else if (!ctx.access.permissions.includes(MANAGE) && me?.id !== employeeId) {
    return apiError(
      403,
      ErrorCode.PERMISSION_DENIED,
      'Not permitted to view another employee\'s balance',
      ctx.correlationId,
    );
  }

  const balances = await readBalances(ctx.tx, ctx.tenantId, employeeId, year);

  // Buku besar diminta terpisah lewat `ledgerFor`, bukan disertakan selalu:
  // riwayat mutasi seluruh jenis cuti untuk setiap pembukaan halaman adalah
  // ratusan baris yang hampir tidak pernah dilihat.
  const balanceId = url.searchParams.get('ledgerFor');
  if (balanceId !== null && !z.string().uuid().safeParse(balanceId).success) {
    return apiError(400, ErrorCode.VALIDATION_FAILED, 'Invalid ledgerFor', ctx.correlationId);
  }
  const ledger = balanceId ? await readLedger(ctx.tx, ctx.tenantId, employeeId, balanceId) : undefined;
  if (ledger === null) return apiError(404, ErrorCode.NOT_FOUND, 'Balance not found', ctx.correlationId);

  return NextResponse.json({ balances, ...(ledger ? { ledger } : {}) });
});

const adjustSchema = z.object({
  employeeId: z.string().uuid(),
  leaveTypeId: z.string().uuid(),
  periodYear: z.number().int().min(2000).max(2100),
  days: z.number().min(-365).max(365),
  reason: z.string().trim().min(4).max(500),
});

/** Penyesuaian manual saldo. Selalu berbuku besar dan selalu diaudit. */
export const POST = defineRoute('POST /api/leave/balances', async (req, ctx) => {
  const parsed = adjustSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError(
      400,
      ErrorCode.VALIDATION_FAILED,
      'A balance adjustment needs a number of days and a reason.',
      ctx.correlationId,
    );
  }

  try {
    return NextResponse.json(await adjustBalance(ctx.tx, ctx.tenantId, parsed.data, ctx.userId));
  } catch (error) {
    if (error instanceof LeaveError) return leaveErrorResponse(error, ctx.correlationId);
    throw error;
  }
});
