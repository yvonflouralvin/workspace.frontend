import { NextRequest } from "next/server";
import { forwardToBackend } from "@repo/network/server";

const HR_API_URL = process.env.HR_API_URL!;

export async function GET(request: NextRequest) {
  return forwardToBackend(request, HR_API_URL, "/hr/presences");
}

export async function PUT(request: NextRequest) {
  return forwardToBackend(request, HR_API_URL, "/hr/presences");
}
