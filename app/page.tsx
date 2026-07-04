"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  IconButton,
  InputAdornment,
  Paper,
  TextField,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Stack
} from "@mui/material";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import EventNoteOutlinedIcon from "@mui/icons-material/EventNoteOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import LocalPharmacyOutlinedIcon from "@mui/icons-material/LocalPharmacyOutlined";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import CircleIcon from "@mui/icons-material/Circle";
import useSWR from "swr";

type SidebarItem = {
  label: string;
  icon: ReactNode;
};

type InventoryItem = {
  recordId: string;
  itemName: string;
  category: string;
  stationLocation: string;
  onHandStock: number;
  unitOfMeasure: string;
  lowStockThreshold: number;
  earliestExpiryDate: string;
};

type InventoryResponse = {
  items: InventoryItem[];
  total: number;
  fetchedAt: string;
};

type CatalogRow = {
  id: string;
  item: string;
  category: string;
  maintainingQty: number;
  zones: Record<string, number>;
  totalStock: number;
  earliestExpiryDate: string;
  recordIds: string[];
};

const sidebarItems: SidebarItem[] = [
  { label: "MASTER DASHBOARD", icon: <DashboardOutlinedIcon fontSize="small" /> },
  { label: "ISSUE MEDICINE", icon: <LocalPharmacyOutlinedIcon fontSize="small" /> },
  { label: "INBOUND / RESTOCK", icon: <Inventory2OutlinedIcon fontSize="small" /> },
  { label: "REORDER SHOPPING", icon: <ShoppingCartOutlinedIcon fontSize="small" /> },
  { label: "EXPIRY ALERTS", icon: <WarningAmberOutlinedIcon fontSize="small" /> },
  { label: "MONTHLY REPORT", icon: <EventNoteOutlinedIcon fontSize="small" /> },
  { label: "ADMIN & LOGGER", icon: <AdminPanelSettingsOutlinedIcon fontSize="small" /> },
];

const zoneColumns = ["CLINIC", "CBB 6056", "MGF 138", "RER 699", "WQC 241", "WSB 853"] as const;

const zoneLookup: Record<string, string> = {
  clinic: "CLINIC",
  "cbb 6056": "CBB 6056",
  cbb6056: "CBB 6056",
  "mgf 138": "MGF 138",
  mgf138: "MGF 138",
  "rer 699": "RER 699",
  rer699: "RER 699",
  "wqc 241": "WQC 241",
  wqc241: "WQC 241",
  "wsb 853": "WSB 853",
  wsb853: "WSB 853",
};

function fetchInventory(url: string) {
  return fetch(url, { cache: "no-store" }).then(async (response) => {
    const payload = (await response.json().catch(() => null)) as InventoryResponse | { message?: string } | null;

    if (!response.ok) {
      throw new Error(payload && typeof payload === "object" && "message" in payload ? payload.message || "Failed to load inventory." : "Failed to load inventory.");
    }

    return payload as InventoryResponse;
  });
}

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function parseExpiry(value: string) {
  if (!value || value === "N/A") {
    return null;
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function groupInventory(items: InventoryItem[]): CatalogRow[] {
  const groups = new Map<string, CatalogRow>();

  for (const item of items) {
    const groupKey = `${normalizeText(item.itemName)}|${normalizeText(item.category)}`;
    const zone = zoneLookup[normalizeText(item.stationLocation)] ?? item.stationLocation;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        id: item.recordId,
        item: item.itemName,
        category: item.category,
        maintainingQty: item.lowStockThreshold,
        zones: {
          "CLINIC": 0,
          "CBB 6056": 0,
          "MGF 138": 0,
          "RER 699": 0,
          "WQC 241": 0,
          "WSB 853": 0,
        },
        totalStock: 0,
        earliestExpiryDate: item.earliestExpiryDate,
        recordIds: [item.recordId],
      });
    }

    const group = groups.get(groupKey)!;
    group.maintainingQty = Math.max(group.maintainingQty, item.lowStockThreshold);
    group.totalStock += item.onHandStock;
    group.recordIds = Array.from(new Set([...group.recordIds, item.recordId]));

    const currentExpiry = parseExpiry(group.earliestExpiryDate);
    const nextExpiry = parseExpiry(item.earliestExpiryDate);

    if (!currentExpiry || (nextExpiry && nextExpiry < currentExpiry)) {
      group.earliestExpiryDate = item.earliestExpiryDate;
    }

    if (zone in group.zones) {
      group.zones[zone] += item.onHandStock;
    }
  }

  return Array.from(groups.values()).sort((left, right) => left.item.localeCompare(right.item));
}

function deriveStats(rows: CatalogRow[]) {
  const now = new Date();
  const ninetyDays = 1000 * 60 * 60 * 24 * 90;

  return {
    totalCatalogItems: rows.length,
    lowStockWarnings: rows.filter((row) => row.totalStock < row.maintainingQty).length,
    nearExpiry: rows.filter((row) => {
      const expiry = parseExpiry(row.earliestExpiryDate);
      return expiry !== null && expiry.getTime() >= now.getTime() && expiry.getTime() - now.getTime() <= ninetyDays;
    }).length,
    expiredBatches: rows.filter((row) => {
      const expiry = parseExpiry(row.earliestExpiryDate);
      return expiry !== null && expiry.getTime() < now.getTime();
    }).length,
  };
}

function Sidebar({ activeRoute, onChange }: { activeRoute: string; onChange: (label: string) => void }) {
  return (
    <Box
      sx={{
        width: { xs: "100%", md: 320 },
        minHeight: { xs: 0, md: "100vh" },
        bgcolor: "#17263f",
        color: "#fff",
        p: 2.5,
      }}
    >
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="overline" sx={{ letterSpacing: 2, color: "rgba(255,255,255,0.55)" }}>
            Medicine Inventory
          </Typography>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>
            Navigation
          </Typography>
        </Box>

        <Stack spacing={1}>
          {sidebarItems.map((item) => {
            const active = item.label === activeRoute;

            return (
              <Button
                key={item.label}
                onClick={() => onChange(item.label)}
                startIcon={item.icon}
                sx={{
                  justifyContent: "flex-start",
                  px: 2,
                  py: 1.4,
                  borderRadius: 2,
                  textTransform: "uppercase",
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: 1,
                  color: active ? "#fff" : "rgba(255,255,255,0.8)",
                  bgcolor: active ? "#2563eb" : "transparent",
                  border: "1px solid",
                  borderColor: active ? "rgba(255,255,255,0.12)" : "transparent",
                  "&:hover": {
                    bgcolor: active ? "#1d4ed8" : "rgba(255,255,255,0.08)",
                  },
                }}
              >
                {item.label}
              </Button>
            );
          })}
        </Stack>
      </Stack>
    </Box>
  );
}

function StatCard({ label, value, color, icon }: { label: string; value: number; color: string; icon: ReactNode }) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 3, height: "100%" }}>
      <CardContent sx={{ p: 2.25, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 800, color: "text.secondary" }}>
            {label}
          </Typography>
          <Typography variant="h4" sx={{ mt: 0.5, fontWeight: 900, color }}>
            {value}
          </Typography>
        </Box>
        <Box sx={{ color, display: "grid", placeItems: "center", fontSize: 34 }}>{icon}</Box>
      </CardContent>
    </Card>
  );
}

function CatalogMatrix({ rows }: { rows: CatalogRow[] }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 3, overflow: "hidden" }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2.5, py: 2, bgcolor: "#f8fafc" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#2563eb" }} />
          <Typography variant="subtitle1" sx={{ fontWeight: 900, letterSpacing: 0.3 }}>
            ON-HAND STOCK LEVELS MATRIX
          </Typography>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#dc2626" }} />
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Low Stock (Below Maintaining)
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#16a34a" }} />
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Safe Stock
            </Typography>
          </Box>
        </Box>
      </Box>

      <Box sx={{ overflowX: "auto" }}>
        <Box sx={{ minWidth: 1400 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: "2.5fr 1.4fr 1fr repeat(6, 1fr) 1fr", bgcolor: "#eff4fb", borderTop: "1px solid", borderColor: "divider" }}>
            {["Medical Item", "Category", "Maintaining Qty", ...zoneColumns, "Total Stock"].map((header) => (
              <Box key={header} sx={{ px: 2, py: 1.5, borderRight: "1px solid", borderColor: "divider" }}>
                <Typography variant="caption" sx={{ fontWeight: 900, letterSpacing: 1, color: "text.secondary" }}>
                  {header}
                </Typography>
              </Box>
            ))}
          </Box>

          {rows.map((row, index) => {
            const lowStock = row.totalStock < row.maintainingQty;

            return (
              <Box
                key={row.id + index}
                sx={{
                  display: "grid",
                  gridTemplateColumns: "2.5fr 1.4fr 1fr repeat(6, 1fr) 1fr",
                  bgcolor: index % 2 === 0 ? "#fff" : "#fbfdff",
                  borderTop: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Box sx={{ px: 2, py: 2, borderRight: "1px solid", borderColor: "divider" }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 900 }}>
                    {row.item}
                  </Typography>
                  <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.4 }}>
                    {row.recordIds.join(", ")}
                  </Typography>
                </Box>
                <Box sx={{ px: 2, py: 2, borderRight: "1px solid", borderColor: "divider" }}>
                  <Chip label={row.category} size="small" sx={{ bgcolor: "#dbeafe", color: "#1d4ed8", fontWeight: 800 }} />
                </Box>
                <Box sx={{ px: 2, py: 2, borderRight: "1px solid", borderColor: "divider" }}>
                  <Typography sx={{ fontWeight: 900 }}>{row.maintainingQty}</Typography>
                </Box>
                {zoneColumns.map((column) => {
                  const quantity = row.zones[column];

                  return (
                    <Box key={`${row.id}-${column}`} sx={{ px: 2, py: 2, borderRight: "1px solid", borderColor: "divider" }}>
                      <Typography sx={{ fontWeight: quantity > 0 ? 700 : 500, color: quantity > 0 ? "text.primary" : "text.disabled" }}>
                        {quantity}
                      </Typography>
                    </Box>
                  );
                })}
                <Box sx={{ px: 2, py: 2 }}>
                  <Typography sx={{ fontWeight: 900, color: lowStock ? "#dc2626" : "#16a34a" }}>
                    {row.totalStock}
                  </Typography>
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>
    </Paper>
  );
}

export default function Home() {
  const [activeRoute, setActiveRoute] = useState("MASTER DASHBOARD");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All Categories");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { data, error, isLoading } = useSWR<InventoryResponse, Error>(
    `/api/inventory/active?search=${encodeURIComponent(searchQuery.trim())}`,
    fetchInventory,
    {
      revalidateOnFocus: true,
      keepPreviousData: true,
    }
  );

  const groupedRows = useMemo(() => groupInventory(data?.items ?? []), [data?.items]);
  const categoryFilters = useMemo(
    () => ["All Categories", ...Array.from(new Set(groupedRows.map((row) => row.category))).sort()],
    [groupedRows]
  );
  const stats = useMemo(() => deriveStats(groupedRows), [groupedRows]);

  const filteredRows = useMemo(
    () =>
      groupedRows.filter((row) => {
        const matchesCategory = selectedCategory === "All Categories" || row.category === selectedCategory;

        return matchesCategory;
      }),
    [groupedRows, selectedCategory]
  );

  if (!mounted) {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", bgcolor: "#eef2f7", px: 3, textAlign: "center" }}>
        <Box>
          <Typography variant="overline" sx={{ color: "text.secondary", fontWeight: 900, letterSpacing: 1.5 }}>
            Medicine Inventory
          </Typography>
          <Typography variant="h5" sx={{ fontWeight: 900, mt: 1 }}>
            Loading dashboard...
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#e8edf4" }}>
      <Box sx={{ display: { xs: "block", md: "grid" }, gridTemplateColumns: { md: "320px 1fr" }, minHeight: "100vh" }}>
        <Sidebar activeRoute={activeRoute} onChange={setActiveRoute} />

        <Box sx={{ p: { xs: 2, md: 3 }, bgcolor: "#eef2f7" }}>
          <Stack spacing={2.5}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <Box>
                <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 900, letterSpacing: 1.5 }}>
                  MASTER DASHBOARD
                </Typography>
                <Typography variant="h4" sx={{ fontWeight: 900, letterSpacing: -0.5 }}>
                  Inventory Control Center
                </Typography>
              </Box>
              <IconButton>
                <MoreVertIcon />
              </IconButton>
            </Box>

            <Box
              sx={{
                display: "grid",
                gap: 2,
                gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" },
              }}
            >
              <StatCard label="Total Catalog Items" value={stats.totalCatalogItems} color="#2563eb" icon={<Inventory2OutlinedIcon />} />
              <StatCard label="Low Stock Warnings" value={stats.lowStockWarnings} color="#dc2626" icon={<WarningAmberOutlinedIcon />} />
              <StatCard label="Near Expiry (<90D)" value={stats.nearExpiry} color="#ea580c" icon={<CircleIcon />} />
              <StatCard label="Expired Batches" value={stats.expiredBatches} color="#16a34a" icon={<CircleIcon />} />
            </Box>

            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
              <Stack spacing={2}>
                <TextField
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search items by name, description, etc..."
                  fullWidth
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchOutlinedIcon fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                />

                <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 1.5, alignItems: { md: "center" } }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 900, minWidth: 140 }}>
                    FILTER CATEGORY:
                  </Typography>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    {categoryFilters.map((category) => {
                      const active = selectedCategory === category;

                      return (
                        <Button
                          key={category}
                          onClick={() => setSelectedCategory(category)}
                          variant={active ? "contained" : "outlined"}
                          sx={{
                            borderRadius: 999,
                            textTransform: "none",
                            fontWeight: 800,
                            bgcolor: active ? "#2563eb" : "#fff",
                            color: active ? "#fff" : "#334155",
                          }}
                        >
                          {category}
                        </Button>
                      );
                    })}
                  </Box>
                </Box>
              </Stack>
            </Paper>

            <Box sx={{ bgcolor: "#fff", borderRadius: 3, overflow: "hidden" }}>
              <Box sx={{ px: 2, py: 1.5 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 900 }}>
                  ON-HAND STOCK LEVELS MATRIX
                </Typography>
                <Divider sx={{ mt: 1.25 }} />
              </Box>

              <Box sx={{ px: 2, pb: 2 }}>
                {error ? (
                  <Alert severity="error">{error.message}</Alert>
                ) : isLoading && filteredRows.length === 0 ? (
                  <Alert severity="info">Loading live inventory...</Alert>
                ) : filteredRows.length === 0 ? (
                  <Alert severity="info">No rows match the current search and category filters.</Alert>
                ) : null}
                <CatalogMatrix rows={filteredRows} />
              </Box>
            </Box>
          </Stack>
        </Box>
      </Box>
    </Box>
  );
}