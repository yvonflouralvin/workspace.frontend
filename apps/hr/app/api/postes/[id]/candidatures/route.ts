import { NextRequest } from "next/server";
import { forwardToBackend } from "@repo/network/server";

const HR_API_URL = process.env.HR_API_URL!;
type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return forwardToBackend(request, HR_API_URL, `/hr/postes/${id}/candidatures`);
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return forwardToBackend(request, HR_API_URL, `/hr/postes/${id}/candidatures`);
}
