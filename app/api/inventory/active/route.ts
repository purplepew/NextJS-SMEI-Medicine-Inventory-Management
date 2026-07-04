import { NextResponse } from 'next/server';

import { getSpreadsheet, resolveSheet } from '@/app/lib/googleSheets';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const INVENTORY_SHEET_TITLE = 'Active Inventory';

function toStringValue(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function toNumberValue(value: unknown): number {
  if (typeof value === 'number') {
    return value;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('search')?.trim().toLowerCase() ?? '';

    const doc = await getSpreadsheet();
    const inventorySheet = resolveSheet(doc, [INVENTORY_SHEET_TITLE, 'Active_Inventory', 'ActiveInventory']);

    const rows = await inventorySheet.getRows();
    const items = rows
      .map((row) => ({
        recordId: toStringValue(row.get('Record ID')),
        itemName: toStringValue(row.get('Item Name')),
        category: toStringValue(row.get('Category')),
        stationLocation: toStringValue(row.get('Station Location')),
        onHandStock: toNumberValue(row.get('On-Hand Stock')),
        unitOfMeasure: toStringValue(row.get('Unit of Measure')),
        lowStockThreshold: toNumberValue(row.get('Low Stock Threshold')),
        earliestExpiryDate: toStringValue(row.get('Earliest Expiry Date')),
      }))
      .filter((item) => {
        if (!query) {
          return true;
        }

        return [item.recordId, item.itemName, item.category, item.stationLocation]
          .join(' ')
          .toLowerCase()
          .includes(query);
      });

    return NextResponse.json({
      items,
      total: items.length,
      fetchedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('GET /api/inventory/active failed:', error);

    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : 'Failed to load active inventory.',
      },
      { status: 500 }
    );
  }
}