/**
 * controllers/groupController.js
 * Group CRUD. Members stored as clerkIds directly on the Group doc.
 */

import Group from '../models/Group.js';
import { ApiError } from '../utils/apiError.js';

function isMember(group, clerkId) {
  return group.members.includes(clerkId);
}

function isAdmin(group, clerkId) {
  return group.admins.includes(clerkId);
}

// ── Create ────────────────────────────────────────────────────────────────────

export async function create(req, res, next) {
  try {
    const { name, description, memberIds = [] } = req.body;
    const creator = req.clerkId;

    if (!name?.trim()) throw ApiError.badRequest('Group name required');

    const group = await Group.create({
      name: name.trim(),
      description: description?.trim(),
      creator,
      admins: [creator],
      members: [creator, ...memberIds.filter((id) => id !== creator)],
    });

    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
}

// ── List my groups ────────────────────────────────────────────────────────────

export async function myGroups(req, res, next) {
  try {
    const groups = await Group.find({ members: req.clerkId })
      .select('name description avatar creator admins members createdAt')
      .lean();
    res.json({ groups });
  } catch (err) {
    next(err);
  }
}

// ── Get one group ─────────────────────────────────────────────────────────────

export async function getGroup(req, res, next) {
  try {
    const group = await Group.findById(req.params.groupId).lean();
    if (!group) throw ApiError.notFound('Group not found');
    if (!isMember(group, req.clerkId)) throw ApiError.forbidden();
    res.json({ group });
  } catch (err) {
    next(err);
  }
}

// ── Add member ────────────────────────────────────────────────────────────────

export async function addMember(req, res, next) {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) throw ApiError.notFound('Group not found');
    if (!isAdmin(group, req.clerkId)) throw ApiError.forbidden('Admins only');

    const { memberId } = req.body;
    if (!memberId) throw ApiError.badRequest('memberId required');
    if (!group.members.includes(memberId)) group.members.push(memberId);
    await group.save();

    res.json({ success: true, members: group.members });
  } catch (err) {
    next(err);
  }
}

// ── Kick member ───────────────────────────────────────────────────────────────

export async function kickMember(req, res, next) {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) throw ApiError.notFound('Group not found');
    if (!isAdmin(group, req.clerkId)) throw ApiError.forbidden('Admins only');

    const { memberId } = req.body;
    if (!memberId) throw ApiError.badRequest('memberId required');
    if (memberId === req.clerkId) throw ApiError.badRequest('Cannot kick yourself');
    if (memberId === group.creator) throw ApiError.badRequest('Cannot kick the creator');

    group.members = group.members.filter((id) => id !== memberId);
    group.admins = group.admins.filter((id) => id !== memberId);
    await group.save();

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ── Promote / demote admin ────────────────────────────────────────────────────

export async function manageAdmin(req, res, next) {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) throw ApiError.notFound('Group not found');
    if (!isAdmin(group, req.clerkId)) throw ApiError.forbidden('Admins only');

    const { targetId, action } = req.body;
    if (!['promote', 'demote'].includes(action)) throw ApiError.badRequest('Invalid action');
    if (!isMember(group, targetId)) throw ApiError.badRequest('Target is not a member');

    if (action === 'promote') {
      if (!group.admins.includes(targetId)) group.admins.push(targetId);
    } else {
      if (targetId === group.creator) throw ApiError.badRequest('Cannot demote the creator');
      group.admins = group.admins.filter((id) => id !== targetId);
    }
    await group.save();

    res.json({ success: true, admins: group.admins });
  } catch (err) {
    next(err);
  }
}

// ── Rename ────────────────────────────────────────────────────────────────────

export async function rename(req, res, next) {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) throw ApiError.notFound('Group not found');
    if (!isAdmin(group, req.clerkId)) throw ApiError.forbidden('Admins only');

    const { name } = req.body;
    if (!name?.trim()) throw ApiError.badRequest('Name required');

    group.name = name.trim();
    await group.save();
    res.json({ success: true, name: group.name });
  } catch (err) {
    next(err);
  }
}

// ── Delete ────────────────────────────────────────────────────────────────────

export async function deleteGroup(req, res, next) {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) throw ApiError.notFound('Group not found');
    if (group.creator !== req.clerkId) throw ApiError.forbidden('Only the creator can delete');

    await group.deleteOne();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
