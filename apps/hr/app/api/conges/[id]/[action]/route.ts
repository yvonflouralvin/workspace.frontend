import { NextRequest, NextResponse } from "next/server";
import { forwardToBackend } from "@repo/network/server";

const HR_API_URL = process.env.HR_API_URL!;
const ACTIONS = new Set(["decision", "annuler"]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; action: string }> }
) {
  const { id, action } = await params;
  if (!ACTIONS.has(action)) return NextResponse.json({ message: "Action inconnue" }, { status: 404 });
  return forwardToBackend(request, HR_API_URL, `/hr/conges/${id}/${action}`);
}
