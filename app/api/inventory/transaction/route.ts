import { randomUUID } from 'node:crypto';

import { NextRequest, NextResponse } from 'next/server';

import { getSpreadsheet, resolveSheet } from '@/app/lib/googleSheets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const INVENTORY_SHEET_TITLE = 'Active Inventory';
const TRANSACTION_LOG_SHEET_TITLE = 'Transaction Log';

type TransactionAction = 'IN' | 'OUT';

type TransactionPayload = {
  recordId: string;
  action: TransactionAction;
  quantity: number;
  stationCode: string;
  staffPin: string;
  remarks: string;
};

type SpreadsheetRowLike = {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
  save: () => Promise<void>;
};

function parsePayload(body: unknown): TransactionPayload {
  if (!body || typeof body !== 'object') {
    throw new Error('Request body must be a JSON object.');
  }

  const input = body as Record<string, unknown>;
  const recordId = typeof input.recordId === 'string' ? input.recordId.trim() : '';
  const action = input.action === 'IN' || input.action === 'OUT' ? input.action : null;
  const quantity = typeof input.quantity === 'number' ? input.quantity : Number(input.quantity);
  const stationCode = typeof input.stationCode === 'string' ? input.stationCode.trim() : '';
  const staffPin = typeof input.staffPin === 'string' ? input.staffPin.trim() : '';
  const remarks = typeof input.remarks === 'string' ? input.remarks.trim() : '';

  if (!recordId) {
    throw new Error('recordId is required.');
  }

  if (!action) {
    throw new Error('action must be either "IN" or "OUT".');
  }

  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('quantity must be a positive number.');
  }

  if (!stationCode) {
    throw new Error('stationCode is required.');
  }

  if (!staffPin) {
    throw new Error('staffPin is required.');
  }

  return {
    recordId,
    action,
    quantity,
    stationCode,
    staffPin,
    remarks,
  };
}

function toStringValue(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function toNumberValue(value: unknown): number {
  if (typeof value === 'number') {
    return value;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function buildUpdatedItem(row: SpreadsheetRowLike, recordId: string, updatedStock: number) {
  return {
    recordId,
    itemName: toStringValue(row.get('Item Name')),
    category: toStringValue(row.get('Category')),
    stationLocation: toStringValue(row.get('Station Location')),
    onHandStock: updatedStock,
    unitOfMeasure: toStringValue(row.get('Unit of Measure')),
    lowStockThreshold: toNumberValue(row.get('Low Stock Threshold')),
    earliestExpiryDate: toStringValue(row.get('Earliest Expiry Date')),
  };
}

export async function POST(request: NextRequest) {
  try {
    const payload = parsePayload(await request.json());
    const doc = await getSpreadsheet();
    const inventorySheet = resolveSheet(doc, [INVENTORY_SHEET_TITLE, 'Active_Inventory', 'ActiveInventory']);
    const transactionSheet = resolveSheet(doc, [TRANSACTION_LOG_SHEET_TITLE, 'Transaction_Log', 'TransactionLog']);

    const inventoryRows = (await inventorySheet.getRows()) as unknown as SpreadsheetRowLike[];
    const inventoryRow = inventoryRows.find((row) => toStringValue(row.get('Record ID')) === payload.recordId);

    if (!inventoryRow) {
      return NextResponse.json(
        { message: 'No inventory item found for the provided recordId.' },
        { status: 404 }
      );
    }

    const currentStock = toNumberValue(inventoryRow.get('On-Hand Stock'));

    if (!Number.isFinite(currentStock)) {
      return NextResponse.json(
        { message: 'The matching inventory row has an invalid On-Hand Stock value.' },
        { status: 500 }
      );
    }

    const stockDelta = payload.action === 'IN' ? payload.quantity : -payload.quantity;
    const updatedStock = currentStock + stockDelta;

    if (updatedStock < 0) {
      return NextResponse.json(
        { message: 'Insufficient stock for this OUT transaction.' },
        { status: 409 }
      );
    }

    const timestamp = new Date().toISOString();
    const logId = `LOG-${randomUUID()}`;

    await transactionSheet.addRow({
      'Log ID': logId,
      Timestamp: timestamp,
      'Record ID': payload.recordId,
      'Transaction Type': payload.action,
      Quantity: payload.quantity,
      'Station Code': payload.stationCode,
      'Staff PIN': payload.staffPin,
      Remarks: payload.remarks,
    });

    inventoryRow.set('On-Hand Stock', updatedStock);
    await inventoryRow.save();

    const updatedItem = buildUpdatedItem(inventoryRow, payload.recordId, updatedStock);

    return NextResponse.json(
      {
        message: 'Transaction recorded successfully.',
        item: updatedItem,
        transaction: {
          logId,
          timestamp,
          recordId: payload.recordId,
          action: payload.action,
          quantity: payload.quantity,
          stationCode: payload.stationCode,
          staffPin: payload.staffPin,
          remarks: payload.remarks,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error.';

    console.error('POST /api/inventory/transaction failed:', error);

    return NextResponse.json(
      {
        message: 'Failed to process inventory transaction.',
        error: message,
      },
      { status: 500 }
    );
  }
}