import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createProductWithVariant,
  safeRevalidateMenuTag,
  updateProductImage,
  updateVariantPrice,
} from "@/lib/store";
import { requireStaffRole } from "@/lib/api-auth";
import { isLiveDatabaseConfigured, prisma } from "@/lib/db";

const UpdatePriceSchema = z.object({
  variantId: z.string().min(1),
  newPrice: z.number().positive(),
});

const UpdateImageSchema = z.object({
  productId: z.string().min(1),
  imageUrl: z.string().max(1000),
});

const PatchMenuSchema = z.union([UpdatePriceSchema, UpdateImageSchema]);

const CreateProductSchema = z.object({
  categoryId: z.string(),
  name: z.string().min(2),
  description: z.string().min(3),
  imageUrl: z.string().optional(),
  price: z.number().positive(),
  size: z.enum(["S", "M", "L", "REGULAR"]).default("M"),
  temp: z.enum(["HOT", "ICED", "BLENDED", "NA"]).default("ICED"),
  prepStation: z.enum(["BARISTA", "KITCHEN"]),
  prepTimeMin: z.number().int().min(1).max(30).default(3),
  dietaryTags: z.array(z.string()).default([]),
});

export async function PATCH(req: NextRequest) {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = PatchMenuSchema.parse(body);

    if ("productId" in parsed) {
      const normalized = parsed.imageUrl.trim();
      const catalog = await updateProductImage({
        productId: parsed.productId,
        imageUrl: normalized || undefined,
        actorId: guard.user.id,
        actorName: guard.user.name,
        actorRole: guard.user.role,
      });

      if (isLiveDatabaseConfigured()) {
        try {
          await prisma.product.update({
            where: { id: parsed.productId },
            data: { imageUrl: normalized || null },
          });
          safeRevalidateMenuTag();
        } catch {
          // Ignore if product only exists in memory
        }
      }

      return NextResponse.json({ ok: true, catalog });
    }

    const catalog = await updateVariantPrice({
      variantId: parsed.variantId,
      newPrice: parsed.newPrice,
      actorId: guard.user.id,
      actorName: guard.user.name,
      actorRole: guard.user.role,
    });

    if (isLiveDatabaseConfigured()) {
      try {
        await prisma.productVariant.update({
          where: { id: parsed.variantId },
          data: { price: parsed.newPrice },
        });
        safeRevalidateMenuTag();
      } catch {
        // Ignore if variant only exists in memory
      }
    }

    return NextResponse.json({ ok: true, catalog });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update menu" },
      { status: 400 }
    );
  }
}

export async function POST(req: NextRequest) {
  const guard = await requireStaffRole(["OWNER_ADMIN"]);
  if ("errorResponse" in guard) return guard.errorResponse;

  try {
    const body = await req.json();
    const parsed = CreateProductSchema.parse(body);
    const product = await createProductWithVariant({
      ...parsed,
      actorId: guard.user.id,
      actorName: guard.user.name,
      actorRole: guard.user.role,
    });

    if (isLiveDatabaseConfigured()) {
      try {
        const v = product.variants[0];
        await prisma.product.create({
          data: {
            id: product.id,
            categoryId: product.categoryId,
            name: product.name,
            slug: product.slug,
            description: product.description,
            imageUrl: product.imageUrl ?? null,
            dietaryTags: product.dietaryTags,
            isFeatured: product.isFeatured,
            isAvailable: product.isAvailable,
            sortOrder: product.sortOrder,
            variants: v
              ? {
                  create: {
                    id: v.id,
                    sku: v.sku,
                    label: v.label,
                    size: v.size,
                    temp: v.temp,
                    price: v.price,
                    prepStation: v.prepStation,
                    prepTimeMin: v.prepTimeMin,
                    isAvailable: v.isAvailable,
                  },
                }
              : undefined,
          },
        });
        safeRevalidateMenuTag();
      } catch {
        // Ignore DB constraint error when running offline/memory
      }
    }

    return NextResponse.json({ ok: true, product });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create item" },
      { status: 400 }
    );
  }
}
